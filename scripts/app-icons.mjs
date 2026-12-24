import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlaneTakeoff } from "lucide-react";

for (const [name, size, scale] of [
  ["travel-192", 192, 1],
  ["travel-512", 512, 1],
  ["apple", 180, 1],
  ["maskable", 512, 0.82],
]) {
  const mark = renderToStaticMarkup(
    createElement(PlaneTakeoff, {
      size: 288,
      strokeWidth: 1.7,
      color: "#17456b",
    }),
  );
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">' +
    '<defs><linearGradient id="sky" x2=".8" y2="1"><stop stop-color="#effaff"/><stop offset=".55" stop-color="#b9dfff"/><stop offset="1" stop-color="#78bcf6"/></linearGradient><linearGradient id="lens" x2=".3" y2="1"><stop stop-color="#ffffff" stop-opacity=".88"/><stop offset=".62" stop-color="#ffffff" stop-opacity=".12"/><stop offset="1" stop-color="#ffffff" stop-opacity=".55"/></linearGradient></defs>' +
    '<rect width="512" height="512" fill="url(#sky)"/><circle cx="256" cy="256" r="213" fill="url(#lens)" stroke="#fff" stroke-opacity=".83" stroke-width="5"/>' +
    '<g transform="translate(256 256) scale(' +
    scale +
    ') translate(-144 -152)">' +
    mark +
    "</g></svg>";
  await sharp(Buffer.from(svg))
    .resize(size)
    .removeAlpha()
    .png()
    .toFile("public/icons/" + name + ".png");
}
