/* The supplied Scan the World model is a single Draco-compressed GLB mesh. */
importScripts("./vendor/draco/draco_wasm_wrapper_gltf.js");

async function loadScan() {
  const [response, module] = await Promise.all([
    fetch("./motherland.glb"),
    DracoDecoderModule({
      locateFile: (file) => new URL("./vendor/draco/" + file, self.location.href).href,
    }),
  ]);

  if (!response.ok) throw new Error("Model download failed (" + response.status + ")");
  const data = await response.arrayBuffer();
  const header = new DataView(data);
  const jsonSize = header.getUint32(12, true);
  const binaryHeader = 20 + jsonSize;
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== data.byteLength || header.getUint32(16, true) !== 0x4e4f534a ||
      header.getUint32(binaryHeader + 4, true) !== 0x004e4942) {
    throw new Error("Invalid GLB model");
  }

  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonSize)));
  const node = model.nodes[model.scenes[model.scene ?? 0].nodes[0]];
  const primitive = model.meshes[node.mesh].primitives[0];
  const draco = primitive.extensions.KHR_draco_mesh_compression;
  const section = model.bufferViews[draco.bufferView];
  const bytes = new Int8Array(data, binaryHeader + 8 + (section.byteOffset ?? 0), section.byteLength);
  const bounds = model.accessors[primitive.attributes.POSITION];
  const decoder = new module.Decoder();
  const mesh = new module.Mesh();

  try {
    const status = decoder.DecodeArrayToMesh(bytes, bytes.length, mesh);
    if (!status.ok() || mesh.num_points() !== bounds.count) throw new Error(status.error_msg());
    const positions = readAttribute(module, decoder, mesh, draco.attributes.POSITION);
    const normals = readAttribute(module, decoder, mesh, draco.attributes.NORMAL);
    const indexCount = mesh.num_faces() * 3;
    const byteCount = indexCount * Uint32Array.BYTES_PER_ELEMENT;
    const pointer = module._malloc(byteCount);
    try {
      if (!pointer || !decoder.GetTrianglesUInt32Array(mesh, byteCount, pointer)) {
        throw new Error("Could not read the scan triangles");
      }
      const indices = new Uint32Array(module.HEAPU32.buffer, pointer, indexCount).slice();
      postMessage({ positions, normals, indices, min: bounds.min, max: bounds.max }, [
        positions.buffer, normals.buffer, indices.buffer,
      ]);
    } finally {
      module._free(pointer);
    }
  } finally {
    module.destroy(mesh);
    module.destroy(decoder);
  }
}

function readAttribute(module, decoder, mesh, id) {
  const attribute = decoder.GetAttributeByUniqueId(mesh, id);
  if (!attribute?.ptr || attribute.num_components() !== 3) throw new Error("Missing scan attribute");
  const count = mesh.num_points() * 3;
  const byteCount = count * Float32Array.BYTES_PER_ELEMENT;
  const pointer = module._malloc(byteCount);

  try {
    if (!pointer || !decoder.GetAttributeDataArrayForAllPoints(mesh, attribute, module.DT_FLOAT32, byteCount, pointer)) {
      throw new Error("Could not read the scan geometry");
    }
    return new Float32Array(module.HEAPF32.buffer, pointer, count).slice();
  } finally {
    module._free(pointer);
  }
}

loadScan().catch((error) => {
  postMessage({ error: error.message });
});
