const status = document.querySelector("[role=status]");
const video = document.querySelector("video");
const controls = [...document.querySelectorAll("button,input")];
const preview = document.querySelector("#preview");
const theme = window.matchMedia("(prefers-color-scheme: dark)");
function syncTheme() {
  document.documentElement.dataset.theme = theme.matches ? "dark" : "light";
}
syncTheme();
theme.addEventListener("change", syncTheme);
let imageUrl,
  previewTimeout,
  hasFrame = false;
function readyFrame() {
  if (hasFrame || channel?.readyState !== "open") return;
  hasFrame = true;
  enabled(true);
  status.textContent = "已连接 · 实时取景";
}
video.addEventListener("playing", readyFrame);
const key = location.hash.slice(1);
const headers = {
  Authorization: "Bearer " + key,
  "Content-Type": "application/json",
};
let peer,
  channel,
  orientation,
  previous,
  recording = false;
function enabled(connected) {
  controls.forEach((control) => {
    control.disabled = !connected || (!hasFrame && control.id !== "disconnect");
  });
  document.querySelector("#finish").hidden = !recording;
  document.querySelector("#record").hidden = recording;
  document.querySelector("#finish").disabled =
    !connected || !hasFrame || !recording;
  document.querySelector("#record").disabled =
    !connected || !hasFrame || recording;
}
function send(data) {
  if (channel?.readyState === "open") channel.send(JSON.stringify(data));
}
function stop(text) {
  hasFrame = false;
  clearTimeout(previewTimeout);
  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
    imageUrl = undefined;
  }
  if (orientation) window.removeEventListener("deviceorientation", orientation);
  orientation = previous = undefined;
  recording = false;
  enabled(false);
  const old = peer;
  peer = undefined;
  if (old) old.close();
  status.textContent = text;
}
async function connect() {
  enabled(false);
  if (!/^[a-f0-9]{32}$/.test(key))
    throw Error("请使用导演台显示的完整配对链接。");
  const res = await fetch("/offer", { headers });
  if (!res.ok) throw Error("配对已失效。");
  peer = new RTCPeerConnection({ iceServers: [] });
  const pc = peer;
  pc.ontrack = (e) => {
    video.srcObject = e.streams[0] ?? new MediaStream([e.track]);
    video.play().catch(() => {});
  };
  pc.ondatachannel = (e) => {
    channel = e.channel;
    channel.binaryType = "arraybuffer";
    channel.onopen = () => {
      previewTimeout = setTimeout(() => {
        if (!hasFrame) send({ action: "preview" });
      }, 1800);
      enabled(true);
      status.textContent = "已配对，正在等待舞台画面…";
      if (video.videoWidth && video.currentTime > 0) readyFrame();
    };
    channel.onclose = () => stop("已断开，请从导演台重新配对。");
    channel.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) {
        if (data.byteLength > 60000) return;
        const next = URL.createObjectURL(
          new Blob([data], { type: "image/jpeg" }),
        );
        const old = imageUrl;
        imageUrl = next;
        preview.src = next;
        preview.onload = () => {
          preview.hidden = false;
          video.hidden = true;
          readyFrame();
        };
        if (old) URL.revokeObjectURL(old);
        return;
      }
      const update = JSON.parse(data);
      if (typeof update.recording === "boolean") {
        recording = update.recording;
        enabled(true);
      }
      if (Number.isFinite(update.lens)) {
        const value = Math.round(update.lens);
        document.querySelector("#lens").value = String(value);
        document.querySelector("#lens-value").value = value + " mm";
      }
      if (update.message && update.message !== "手机已连接")
        status.textContent = update.message;
    };
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed")
      stop("同一网络上的直连失败，请重新配对。");
  };
  await pc.setRemoteDescription(await res.json());
  await pc.setLocalDescription(await pc.createAnswer());
  if (pc.iceGatheringState !== "complete")
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("本地网络候选收集超时。")),
        12000,
      );
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  const saved = await fetch("/answer", {
    method: "POST",
    headers,
    body: JSON.stringify(pc.localDescription),
  });
  if (!saved.ok)
    throw Error(saved.status === 409 ? "此链接已有取景设备。" : "连接已过期。");
}
for (const button of document.querySelectorAll(
  "[data-yaw],[data-pitch],[data-move],[data-lift]",
)) {
  const [key, value] = Object.entries(button.dataset)[0];
  button.onclick = () => send({ [key]: Number(value) });
}
document.querySelector("#lens").oninput = (e) => {
  document.querySelector("#lens-value").value = e.target.value + " mm";
  send({ lens: Number(e.target.value) });
};
document.querySelector("#record").onclick = () => send({ action: "record" });
document.querySelector("#finish").onclick = () => send({ action: "finish" });
document.querySelector("#disconnect").onclick = () => {
  send({ action: "disconnect" });
  stop("已断开连接。");
};
document.querySelector("#motion").onclick = async () => {
  try {
    if (!window.DeviceOrientationEvent || !isSecureContext)
      throw Error("此浏览器未开放方向传感器，可使用机位按钮。");
    if (
      DeviceOrientationEvent.requestPermission &&
      (await DeviceOrientationEvent.requestPermission()) !== "granted"
    )
      throw Error("传感器权限未开启，可使用机位按钮。");
    if (orientation) return;
    orientation = (e) => {
      if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta)) return;
      const current = [e.alpha, e.beta];
      if (previous)
        send({
          yaw: ((previous[0] - current[0] + 540) % 360) - 180,
          pitch: current[1] - previous[1],
        });
      previous = current;
    };
    window.addEventListener("deviceorientation", orientation);
    status.textContent = "手机转动已开启";
  } catch (e) {
    status.textContent = e.message;
  }
};
window.addEventListener("pagehide", () => stop("已断开。"));
connect().catch((e) => stop(e.message));
