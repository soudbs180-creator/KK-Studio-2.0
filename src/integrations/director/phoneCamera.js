import qrCode from "qrcode-generator";
import { invoke, isTauri } from "@tauri-apps/api/core";

export function connectPhoneCamera({
  canvas,
  readView,
  setView,
  draw,
  saveTake,
  status,
  link,
  button,
  canDrive,
}) {
  let peer,
    channel,
    timer,
    stream,
    previewTimer,
    jpegPreview = false,
    recording,
    keys = [],
    active = false,
    epoch = 0;
  function say(message) {
    status(message);
    if (channel?.readyState === "open")
      channel.send(
        JSON.stringify({
          message,
          lens: readView().lens,
          recording: recording !== undefined,
        }),
      );
  }
  function frame() {
    if (recording === undefined) return;
    const time = Math.min(
      600,
      Math.round((performance.now() - recording) / 10) / 100,
    );
    const entry = { time, value: readView() };
    if (keys.at(-1)?.time === time) keys[keys.length - 1] = entry;
    else keys.push(entry);
  }
  function finish() {
    if (recording === undefined) return;
    frame();
    const take = keys;
    keys = [];
    recording = undefined;
    saveTake(take);
    say("手机机位轨迹已保存");
  }
  async function close() {
    ++epoch;
    active = false;
    clearInterval(timer);
    clearInterval(previewTimer);
    jpegPreview = false;
    const pc = peer;
    peer = undefined;
    channel = undefined;
    try {
      finish();
    } finally {
      pc?.close();
      stream?.getTracks().forEach((t) => t.stop());
      stream = undefined;
      document.getElementById("phonePairing").hidden = true;
      document.getElementById("phoneCode").removeAttribute("src");
      link.hidden = true;
      link.removeAttribute("href");
      link.textContent = "";
      button.textContent = "连接手机取景";
      if (isTauri()) await invoke("director_pair_close").catch(() => {});
    }
  }
  function input(raw) {
    if (typeof raw !== "string" || raw.length > 512) return;
    const cmd = JSON.parse(raw);
    if (cmd.action === "preview") {
      jpegPreview = true;
      return;
    }
    if (cmd.action === "disconnect") {
      void close();
      return;
    }
    if (!canDrive()) throw Error("请先停止舞台预演。");
    if (cmd.action === "record") {
      if (recording === undefined) {
        recording = performance.now();
        keys = [{ time: 0, value: readView() }];
        say("正在录制机位轨迹");
      }
      return;
    }
    if (cmd.action === "finish") {
      finish();
      return;
    }
    const v = readView(),
      clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const finite = (k, min, max) =>
      Number.isFinite(cmd[k]) ? clamp(cmd[k], min, max) : 0;
    const d = v.target.map((n, i) => n - v.position[i]);
    const radius = Math.max(0.01, Math.hypot(...d)),
      rad = Math.PI / 180;
    const yaw = Math.atan2(d[0], d[2]) + finite("yaw", -45, 45) * rad;
    const pitch = clamp(
      Math.asin(clamp(d[1] / radius, -1, 1)) + finite("pitch", -45, 45) * rad,
      -1.54,
      1.54,
    );
    const direction = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ];
    const position = v.position.map((n, i) =>
      clamp(
        n +
          direction[i] * finite("move", -2, 2) +
          (i === 1 ? finite("lift", -2, 2) : 0),
        -9900,
        9900,
      ),
    );
    setView({
      position,
      target: position.map((n, i) => n + direction[i] * radius),
      lens: Number.isFinite(cmd.lens) ? clamp(cmd.lens, 10, 200) : v.lens,
    });
    if (
      recording !== undefined &&
      keys.length < 1999 &&
      performance.now() - recording - (keys.at(-1)?.time ?? 0) * 1000 >= 100
    )
      frame();
    if (
      keys.length >= 1999 ||
      (recording !== undefined && performance.now() - recording >= 599000)
    )
      finish();
  }
  async function start() {
    if (active) return close();
    if (!isTauri())
      throw Error("请从 KK Design 桌面导演台发起，手机使用浏览器连接。");
    if (!canDrive()) throw Error("请先停止舞台预演。");
    const run = ++epoch;
    active = true;
    button.textContent = "断开手机取景";
    const pc = new RTCPeerConnection({ iceServers: [] });
    peer = pc;
    try {
      stream = canvas.captureStream(15);
      for (const t of stream.getTracks()) pc.addTrack(t, stream);
      channel = pc.createDataChannel("director");
      channel.onopen = () => {
        say("手机已连接");
        const preview = document.createElement("canvas");
        const painter = preview.getContext("2d");
        let encoding = false;
        previewTimer = setInterval(() => {
          if (channel?.readyState !== "open") return;
          draw();
          stream?.getVideoTracks()[0]?.requestFrame?.();
          if (
            !jpegPreview ||
            !painter ||
            encoding ||
            channel.bufferedAmount > 65536 ||
            !canvas.width ||
            !canvas.height
          )
            return;
          preview.width = Math.min(480, canvas.width);
          preview.height = Math.max(
            1,
            Math.round((canvas.height * preview.width) / canvas.width),
          );
          painter.drawImage(canvas, 0, 0, preview.width, preview.height);
          encoding = true;
          preview.toBlob(
            async (blob) => {
              try {
                if (
                  blob &&
                  blob.size <
                    Math.min(60000, pc.sctp?.maxMessageSize || 60000) &&
                  peer === pc &&
                  channel?.readyState === "open"
                ) {
                  const bytes = await blob.arrayBuffer();
                  if (peer === pc && channel?.readyState === "open")
                    channel.send(bytes);
                }
              } finally {
                encoding = false;
              }
            },
            "image/jpeg",
            0.6,
          );
        }, 150);
      };
      channel.onmessage = (e) => {
        try {
          input(e.data);
        } catch (err) {
          say(err.message);
        }
      };
      pc.onconnectionstatechange = () => {
        if (
          peer === pc &&
          ["failed", "disconnected"].includes(pc.connectionState)
        ) {
          void close();
          status("手机直连已断开");
        }
      };
      await pc.setLocalDescription(await pc.createOffer());
      if (pc.iceGatheringState !== "complete")
        await new Promise((resolve, reject) => {
          const t = setTimeout(
            () => reject(Error("本地网络候选收集超时。")),
            12000,
          );
          pc.addEventListener("icegatheringstatechange", () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(t);
              resolve();
            }
          });
        });
      if (run !== epoch) return;
      const url = await invoke("director_pair", {
        offer: pc.localDescription.toJSON(),
      });
      if (run !== epoch) return;
      const qr = qrCode(0, "M");
      qr.addData(url);
      qr.make();
      document.getElementById("phoneCode").src = qr.createDataURL(4, 16);
      const pairing = document.getElementById("phonePairing");
      pairing.hidden = false;
      pairing.open = true;
      link.href = url;
      link.textContent = url;
      link.hidden = false;
      say("用同一网络的手机浏览器打开配对链接");
      let polling = false;
      timer = setInterval(async () => {
        if (polling || run !== epoch) return;
        polling = true;
        try {
          const answer = await invoke("director_pair_answer");
          if (answer && run === epoch) {
            clearInterval(timer);
            await pc.setRemoteDescription(answer);
          }
          setView(readView());
        } catch (err) {
          if (run === epoch) {
            await close();
            status(String(err));
          }
        } finally {
          polling = false;
        }
      }, 400);
    } catch (error) {
      if (run === epoch) await close();
      throw error;
    }
  }
  window.addEventListener(
    "pagehide",
    () => {
      void close();
    },
    { once: true },
  );
  return { start, driving: () => channel?.readyState === "open" };
}
