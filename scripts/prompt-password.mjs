// Membaca password dari stdin tanpa menampilkannya:
// - TTY interaktif: echo disembunyikan (raw mode), Backspace didukung.
// - Piped input (mis. `cat file | node script.mjs`): baca satu baris.
// Password tidak pernah lewat argumen CLI (terlihat di shell history)
// dan tidak pernah dicetak ke log.
import { stdin, stdout } from "node:process";

export function readHiddenPassword(label = "Password: ") {
  stdout.write(label);

  if (!stdin.isTTY) {
    return new Promise((resolve, reject) => {
      let buf = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (chunk) => {
        buf += chunk;
        const nl = buf.indexOf("\n");
        if (nl !== -1) {
          stdin.removeAllListeners("data");
          stdin.removeAllListeners("end");
          resolve(buf.slice(0, nl).replace(/\r$/, ""));
        }
      });
      stdin.on("end", () => {
        if (buf) {
          resolve(buf.replace(/\r?\n$/, ""));
        } else {
          reject(new Error("Password kosong."));
        }
      });
    });
  }

  return new Promise((resolve) => {
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (ch) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.removeListener("data", onData);
        stdin.pause();
        stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        // Ctrl+C
        stdin.setRawMode(false);
        stdout.write("\n");
        process.exit(130);
      } else if (ch === "\u007f" || ch === "\b") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}
