(() => {
  const canvas = document.querySelector("#statue");
  const controls = document.querySelector("#viewer-controls");
  const status = document.querySelector("#viewer-status");
  const help = document.querySelector("#viewer-help");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  const unavailable = "The 3D scan could not open here. You can still download it below.";

  if (!gl?.getExtension("OES_element_index_uint") || typeof Worker === "undefined") {
    status.textContent = unavailable;
    return;
  }

  status.textContent = "Loading 3D scan…";

  const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    uniform vec3 center;
    uniform vec2 yaw;
    uniform vec2 tilt;
    uniform vec2 scale;
    uniform float depthScale;
    varying mediump vec3 viewNormal;

    vec3 rotate(vec3 point) {
      vec3 turned = vec3(
        point.x * yaw.x + point.z * yaw.y,
        point.y,
        point.z * yaw.x - point.x * yaw.y
      );
      return vec3(turned.x, turned.y * tilt.x - turned.z * tilt.y,
                  -turned.z * tilt.x - turned.y * tilt.y);
    }

    void main() {
      vec3 view = rotate(position - center);
      gl_Position = vec4(view.xy * scale, view.z * depthScale, 1.0);
      viewNormal = rotate(normal);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying mediump vec3 viewNormal;
    void main() {
      vec3 n = normalize(viewNormal);
      float key = max(dot(n, normalize(vec3(-0.45, 0.8, -0.75))), 0.0);
      float fill = max(dot(n, normalize(vec3(0.65, 0.25, -0.35))), 0.0);
      float rim = max(dot(n, normalize(vec3(0.6, 0.35, 0.65))), 0.0);
      vec3 stone = vec3(0.82, 0.79, 0.73);
      gl_FragColor = vec4(stone * (0.39 + 0.48 * key + 0.17 * fill + 0.16 * rim), 1.0);
    }
  `;

  let worker;
  try {
    worker = new Worker("./scan-decoder.js?v=0549218");
  } catch {
    status.textContent = unavailable;
    return;
  }

  worker.addEventListener("error", (event) => {
    console.error(event.message);
    worker.terminate();
    status.textContent = unavailable;
  });

  worker.addEventListener("message", ({ data }) => {
    worker.terminate();
    if (data.error) {
      console.error(data.error);
      status.textContent = unavailable;
      return;
    }
    try {
      showScan(data);
    } catch (error) {
      console.error(error);
      status.textContent = unavailable;
    }
  }, { once: true });

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  function showScan({ positions, normals, indices, min, max }) {
    const program = gl.createProgram();
    const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);

    for (const [name, data] of [["position", positions], ["normal", normals]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);

    const center = min.map((value, axis) => (value + max[axis]) / 2);
    const [spanX, height, spanZ] = max.map((value, axis) => value - min[axis]);
    const width = Math.hypot(spanX, spanZ);
    const yawUniform = gl.getUniformLocation(program, "yaw");
    const tiltUniform = gl.getUniformLocation(program, "tilt");
    const scaleUniform = gl.getUniformLocation(program, "scale");
    gl.uniform3fv(gl.getUniformLocation(program, "center"), center);
    gl.uniform1f(gl.getUniformLocation(program, "depthScale"), 1 / height);

    let yaw = 4.25;
    let tilt = 0.12;
    let zoom = 1;
    let drag = null;
    let frame = null;

    function draw() {
      frame = null;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const canvasWidth = Math.round(canvas.clientWidth * pixelRatio);
      const canvasHeight = Math.round(canvas.clientHeight * pixelRatio);
      if (!canvasWidth || !canvasHeight) return;
      if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
      }
      const fit = Math.min(canvasWidth / (width * 1.15), canvasHeight / (height * 1.14));
      gl.viewport(0, 0, canvasWidth, canvasHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(yawUniform, Math.cos(yaw), Math.sin(yaw));
      gl.uniform2f(tiltUniform, Math.cos(tilt), Math.sin(tilt));
      gl.uniform2f(scaleUniform, 2 * fit * zoom / canvasWidth, 2 * fit * zoom / canvasHeight);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    }

    function scheduleDraw() {
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function rotate(dx, dy) {
      yaw += dx;
      tilt = Math.max(-0.42, Math.min(0.60, tilt + dy));
      scheduleDraw();
    }

    function adjustZoom(factor) {
      zoom = Math.max(0.7, Math.min(2.1, zoom * factor));
      scheduleDraw();
    }

    const actions = {
      left: () => rotate(-0.22, 0),
      right: () => rotate(0.22, 0),
      up: () => rotate(0, 0.13),
      down: () => rotate(0, -0.13),
      in: () => adjustZoom(1.15),
      out: () => adjustZoom(1 / 1.15),
    };

    controls.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", actions[button.dataset.view]);
    });

    const keyActions = {
      ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
      "+": "in", "=": "in", "-": "out",
    };

    canvas.addEventListener("keydown", (event) => {
      if (!Object.hasOwn(keyActions, event.key)) return;
      event.preventDefault();
      actions[keyActions[event.key]]();
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });

    canvas.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      const dx = (event.clientX - drag.x) * 0.012;
      const dy = event.pointerType === "touch" ? 0 : (event.clientY - drag.y) * 0.008;
      drag.x = event.clientX;
      drag.y = event.clientY;
      rotate(dx, dy);
    });

    canvas.addEventListener("lostpointercapture", () => { drag = null; });
    const newSize = new ResizeObserver(scheduleDraw);
    canvas.addEventListener("webglcontextlost", () => {
      newSize.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      canvas.hidden = true;
      controls.hidden = true;
      help.hidden = true;
      status.textContent = unavailable;
      status.hidden = false;
    });

    canvas.hidden = false;
    controls.hidden = false;
    help.hidden = false;
    status.hidden = true;
    newSize.observe(canvas);
    draw();
  }
})();
