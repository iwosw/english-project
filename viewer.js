(() => {
  const canvas = document.querySelector("#statue");
  if (typeof statueVertices === "undefined") return;

  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return;

  const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec3 color;
    uniform vec2 yaw;
    uniform vec2 tilt;
    uniform vec2 scale;
    varying vec3 vColor;

    vec3 rotate(vec3 point) {
      vec3 turned = vec3(
        point.x * yaw.x - point.y * yaw.y,
        point.x * yaw.y + point.y * yaw.x,
        point.z
      );
      return vec3(turned.x, turned.z * tilt.x + turned.y * tilt.y,
                  turned.y * tilt.x - turned.z * tilt.y);
    }

    void main() {
      vec3 view = rotate(position - vec3(0.0, 0.0, 3.05));
      gl_Position = vec4(view.xy * scale, view.z / 10.0, 1.0);
      vec3 n = normalize(rotate(normal));
      float key = max(dot(n, normalize(vec3(-0.5, 0.8, -0.75))), 0.0);
      float rim = max(dot(n, normalize(vec3(0.6, 0.4, 0.65))), 0.0);
      vColor = color * (0.50 + 0.49 * key + 0.19 * rim);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    Uint8Array.from(atob(statueVertices), (byte) => byte.charCodeAt(0)),
    gl.STATIC_DRAW,
  );
  for (const [component, offset] of [["position", 0], ["normal", 12], ["color", 24]]) {
    const location = gl.getAttribLocation(program, component);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 36, offset);
  }

  const indices = Uint8Array.from(atob(statueIndices), (byte) => byte.charCodeAt(0));
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);

  const yawUniform = gl.getUniformLocation(program, "yaw");
  const tiltUniform = gl.getUniformLocation(program, "tilt");
  const scaleUniform = gl.getUniformLocation(program, "scale");
  let yaw = 0.22;
  let tilt = 0.16;
  let zoom = 1;
  let pointer = null;
  let frame = null;
  const poster = document.querySelector("#statue-poster");
  const controls = document.querySelector("#viewer-controls");
  const help = document.querySelector("#viewer-help");

  function draw() {
    frame = null;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * pixelRatio);
    const height = Math.round(canvas.clientHeight * pixelRatio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const fit = Math.min(width / 5.5, height / 7.45);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(yawUniform, Math.cos(yaw), Math.sin(yaw));
    gl.uniform2f(tiltUniform, Math.cos(tilt), Math.sin(tilt));
    gl.uniform2f(scaleUniform, 2 * fit * zoom / width, 2 * fit * zoom / height);
    gl.drawElements(gl.TRIANGLES, indices.byteLength / 2, gl.UNSIGNED_SHORT, 0);
  }

  function scheduleDraw() {
    if (frame === null) frame = requestAnimationFrame(draw);
  }

  function adjustZoom(factor) {
    zoom = Math.max(0.75, Math.min(1.9, zoom * factor));
    scheduleDraw();
  }

  const actions = {
    left: () => { yaw -= 0.22; scheduleDraw(); },
    right: () => { yaw += 0.22; scheduleDraw(); },
    up: () => { tilt = Math.min(0.60, tilt + 0.13); scheduleDraw(); },
    down: () => { tilt = Math.max(-0.42, tilt - 0.13); scheduleDraw(); },
    in: () => adjustZoom(1.15),
    out: () => adjustZoom(1 / 1.15),
  };

  controls.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", actions[button.dataset.view]);
  });

  canvas.addEventListener("keydown", (event) => {
    const keyActions = {
      ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
      "+": "in", "=": "in", "-": "out",
    };
    const action = keyActions[event.key];
    if (!Object.hasOwn(actions, action)) return;
    event.preventDefault();
    actions[action]();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  canvas.addEventListener("pointermove", (event) => {
    if (pointer?.id !== event.pointerId) return;
    yaw += (event.clientX - pointer.x) * 0.012;
    if (event.pointerType !== "touch") {
      tilt = Math.max(-0.42, Math.min(0.60, tilt + (event.clientY - pointer.y) * 0.008));
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    scheduleDraw();
  });

  canvas.addEventListener("lostpointercapture", () => { pointer = null; });
  canvas.addEventListener("webglcontextlost", () => {
    newSize.disconnect();
    if (frame !== null) cancelAnimationFrame(frame);
    canvas.hidden = true;
    controls.hidden = true;
    help.hidden = true;
    poster.hidden = false;
  });

  canvas.hidden = false;
  controls.hidden = false;
  help.hidden = false;
  poster.hidden = true;
  const newSize = new ResizeObserver(scheduleDraw);
  newSize.observe(canvas);
  scheduleDraw();
})();
