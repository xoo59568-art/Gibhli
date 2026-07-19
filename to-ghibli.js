/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 14-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

import axios from "axios";
import crypto from "crypto";
import FormData from "form-data";

const dataStore = new Map();
const Encoder = {
  async enc({ data, method }) {
    if (method === "combined") {
      const uuid = crypto.randomUUID();
      dataStore.set(uuid, data);
      if (dataStore.size > 1000) {
        const keys = Array.from(dataStore.keys());
        for (let i = 0; i < keys.length - 1000; i++) dataStore.delete(keys[i]);
      }
      return { uuid };
    }
  },
  async dec({ uuid, method }) {
    if (method === "combined") {
      const data = dataStore.get(uuid);
      if (!data) throw new Error(`Data not found for UUID: ${uuid}`);
      return { text: data };
    }
  }
};

/*
 * Created by : febry.is-a.dev
 * * Do not remove the watermark.
 */

const genRandHash = () => {
  const hex = "0123456789abcdef";
  return Array.from({ length: 16 }, () => hex[Math.random() < .05 ? 10 : Math.floor(Math.random() * 16)]).join("");
};

class GhibliGenerator {
  constructor() {
    this._BASE_URL = "https://be.aimirror.fun";
    this._UID = genRandHash();
    this._hash = "";
    this._imageKey = "";
    this._HEADERS = {
      "User-Agent": "AIMirror/6.8.4+179 (android)",
      store: "googleplay",
      uid: this._UID,
      env: "PRO",
      "accept-language": "en",
      "accept-encoding": "gzip",
      "package-name": "com.ai.polyverse.mirror",
      host: "be.aimirror.fun",
      "content-type": "application/json",
      "app-version": "6.8.4+179"
    };
  }

  async enc(data) {
    const { uuid } = await Encoder.enc({ data, method: "combined" });
    return uuid;
  }

  async dec(uuid) {
    const { text } = await Encoder.dec({ uuid, method: "combined" });
    return text;
  }

  _s1(str) {
    return crypto.createHash("sha1").update(str, "utf8").digest("hex");
  }

  async _downloadImage(imageUrl) {
    if (Buffer.isBuffer(imageUrl)) return imageUrl;
    const res = await axios.get(imageUrl, { responseType: "arraybuffer", timeout: 60000 });
    return Buffer.from(res.data);
  }

  async _getToken() {
    const url = `${this._BASE_URL}/app_token/v2`;
    const params = { cropped_image_hash: `${this._hash}.jpg`, uid: this._UID };
    const res = await axios.get(url, { params, headers: this._HEADERS, timeout: 10000 });
    return res.data;
  }

  async _upload(buffer, token) {
    const body = new FormData();
    body.append("name", "ghibli.jpg");
    body.append("key", token.key);
    body.append("policy", token.policy);
    body.append("OSSAccessKeyId", token.OSSAccessKeyId);
    body.append("success_action_status", "200");
    body.append("signature", token.signature);
    body.append("backend_type", "OSS");
    body.append("region", "ap-south-1");
    body.append("file", buffer, { filename: `${this._hash}.jpg`, contentType: "application/octet-stream" });
    await axios.post(token.upload_host, body, {
      headers: { ...body.getHeaders(), "User-Agent": "Dart/3.6 (dart:io)", "Accept-Encoding": "gzip" },
      maxBodyLength: Infinity, maxContentLength: Infinity, timeout: 30000
    });
  }

  async _draw(model_id = 204) {
    const url = `${this._BASE_URL}/draw?uid=${this._UID}`;
    const data = {
      model_id, cropped_image_key: this._imageKey,
      cropped_height: 1024, cropped_width: 768,
      package_name: "com.ai.polyverse.mirror",
      ext_args: { imagine_value2: 50, custom_prompt: "" },
      version: "6.8.4", force_default_pose: true, is_free_trial: true
    };
    const res = await axios.post(url, data, { headers: this._HEADERS, timeout: 20000, validateStatus: () => true });
    return res.data;
  }

  async _pollStatus(drawRequestId) {
    const url = `${this._BASE_URL}/draw/process`;
    const res = await axios.get(url, {
      headers: this._HEADERS,
      params: { draw_request_id: drawRequestId, uid: this._UID },
      timeout: 15000
    });
    return res.data;
  }

  async generate(imageUrl) {
    this._hash = this._s1(crypto.randomUUID());
    const buffer = await this._downloadImage(imageUrl);
    const token = await this._getToken();
    this._imageKey = token.key;
    token.file = buffer;
    await this._upload(buffer, token);
    const drawRes = await this._draw();
    const reqId = drawRes.draw_request_id;
    if (!reqId) throw new Error("Failed to get draw_request_id");
    const taskId = await this.enc({ reqId, uid: this._UID, headers: this._HEADERS, hash: this._hash, imgKey: this._imageKey });
    return { task_id: taskId, reqId };
  }

  async status(taskId) {
    const { reqId, uid, headers, hash, imgKey } = await this.dec(taskId);
    this._UID = uid;
    this._hash = hash;
    this._imageKey = imgKey;
    this._HEADERS = headers;
    const data = await this._pollStatus(reqId);
    return {
      status: data.draw_status || "UNKNOWN",
      progress: data.progress?.process || 0,
      images: data.generated_image_addresses || null,
      msg: data.msg || "OK"
    };
  }
}

async function uploadToSimpan(buffer, filename) {
  const form = new FormData();
  form.append("file", buffer, { filename });
  const res = await axios.post("https://simpan.site/api/upload", form, {
    headers: form.getHeaders(), timeout: 60000
  });
  return res.data.files[0].file.url;
}

async function main() {
  const inputUrl = process.argv[2];
  if (!inputUrl) {
    console.log("\nUsage: node to-ghibli.js <image_url>");
    console.log("Example: node to-ghibli.js https://example.com/photo.jpg\n");
    process.exit(1);
  }

  console.log("[1/4] Downloading image...");
  const client = new GhibliGenerator();
  const generateResult = await client.generate(inputUrl);
  console.log(`[1/4] Task ID: ${generateResult.task_id}`);

  console.log("[2/4] Generating Ghibli style...");
  let attempts = 0;
  let finalResult = null;

  while (attempts < 30) {
    await new Promise(r => setTimeout(r, 3000));
    attempts++;
    const st = await client.status(generateResult.task_id);
    process.stdout.write(`\r[2/4] Progress: ${Math.round(st.progress * 100)}% (${attempts}/30)`);
    if (st.status === "SUCCEED") { finalResult = st; break; }
    if (st.status === "FAILED") throw new Error(st.msg);
  }
  console.log("");

  if (!finalResult?.images?.length) { console.error("No images generated"); process.exit(1); }

  const firstImage = finalResult.images[0];
  console.log("[3/4] Downloading result...");
  const imgRes = await axios.get(firstImage, { responseType: "arraybuffer", timeout: 30000 });
  const buffer = Buffer.from(imgRes.data);

  console.log("[4/4] Uploading to simpan.site...");
  const uploadUrl = await uploadToSimpan(buffer, "ghibli.jpg");

  console.log(`\nDone! ${uploadUrl}\n`);
}

main().catch(e => { console.error(`Error: ${e.message}`); process.exit(1); });
