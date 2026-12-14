import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Home from "../../src/app/page";
test("renders a server-side heading without browser APIs", () => {
  expect(renderToStaticMarkup(<Home />)).toContain("<h1>Travel Agent</h1>");
});
