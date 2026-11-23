import assert from "node:assert/strict";
import test from "node:test";
import {
  assertMcpToolNames,
  checkMcpMounts,
} from "../../scripts/agent/check-mcp-mounts.mjs";

test(
  "M1 tool mounts agree with the projected catalog and retract with the workspace",
  checkMcpMounts,
);

test("the MCP gate rejects ghosts, undeclared handlers and duplicate names", () => {
  assert.throws(
    () => assertMcpToolNames(["ghost"], ["live"], "test"),
    /exposure differs/,
  );
  assert.throws(
    () => assertMcpToolNames([], ["live"], "test"),
    /exposure differs/,
  );
  assert.throws(
    () => assertMcpToolNames(["live", "live"], ["live"], "test"),
    /duplicate/,
  );
});
