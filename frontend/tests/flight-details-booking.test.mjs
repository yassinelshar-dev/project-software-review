import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

// Exercise Omar's actual, unmodified page parser in isolation. Substitute only its
// presentation dependencies; never mount the booking flow or submit a request.
const pageUrl = new URL("../src/app/flights/[id]/book/page.tsx", import.meta.url).href;
const isPage = (url) => url?.startsWith("file:") && fileURLToPath(url).toLowerCase() === fileURLToPath(pageUrl).toLowerCase();
const stub = "data:text/javascript," + encodeURIComponent(`
  export const ButtonLink = 'test-link';
  export const Container = 'test-container';
  export const ErrorState = 'test-error';
  export const PageHeader = 'test-header';
  export const BookFlightFlow = 'test-book-flow';
  export const flightLinks = { search: '/flights' };
`);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (isPage(context.parentURL) && ["@/components/ui", "@/lib/flights/links", "./book-flow"].includes(specifier)) return { url: stub, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (isPage(url)) return { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText };
    return nextLoad(url, context);
  },
});
const { default: BookingPage } = await import(pageUrl);
const find = (node, type) => {
  if (!node || typeof node !== "object") return undefined;
  if (node.type === type) return node.props;
  for (const child of [node.props?.children].flat(Infinity)) {
    const result = find(child, type);
    if (result) return result;
  }
};
const id = "111111111111111111111111";
const render = (query, flightId = id) => BookingPage({ params: Promise.resolve({ id: flightId }), searchParams: Promise.resolve(query) });
try {
  test("details booking URL initializes one form per traveller, including infants", async () => {
    assert.deepEqual(find(await render({ cabin: "Economy", passengers: "4" }), "test-book-flow"), { flightId: id, cabin: "Economy", seats: 4, returnId: undefined });
  });
  test("existing round-trip booking URL preserves one shared cabin and both segments", async () => {
    const returnId = "555555555555555555555555";
    const props = find(await render({ cabin: "Premium Economy", passengers: "3", returnId }), "test-book-flow");
    assert.equal(props.returnId, returnId);
    assert.equal(props.cabin, "Premium Economy");
    assert.equal(props.seats, 3);
  });
  test("legacy passenger default and invalid booking links keep existing behavior", async () => {
    assert.equal(find(await render({ cabin: "Business" }), "test-book-flow").seats, 1);
    for (const query of [{ cabin: "" }, { cabin: "Economy", passengers: "0" }, { cabin: "Economy", passengers: "10" }]) assert.ok(find(await render(query), "test-error"));
    assert.ok(find(await render({ cabin: "Economy" }, "malformed"), "test-error"));
  });
} finally {
  hooks.deregister();
}
