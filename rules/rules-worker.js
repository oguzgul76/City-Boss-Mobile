
"use strict";
import "./rules-storage.js";
import {loadPyodide} from "./vendor/pyodide/pyodide.mjs";
const PROFILE = "/cityboss/profile/cityboss_rules";
const SQLITE_PATH = PROFILE + "/cityboss_match_journal_v1.sqlite3";
const SOURCE = "/cityboss/runtime";
let backend;
async function boot() {
    const storageError = () => {throw Object.assign(new Error("storage"),{code:"storage"});};
    const store = await CityBossRulesStorage.openStore(self.indexedDB).catch(storageError);
    const saved = await store.read().catch(storageError);
    if (saved && (!Number.isSafeInteger(saved.revision) || saved.revision < 1 ||
        !(saved.bytes instanceof Uint8Array) || !saved.bytes.length ||
        saved.bytes.length > 16 * 1024 * 1024)) throw Object.assign(new Error("storage"),{code:"storage"});
    const indexURL = new URL("./vendor/pyodide/", self.location.href).href;

    const py = await loadPyodide({
        indexURL,
        packageBaseUrl:indexURL,
        lockFileURL:new URL("pyodide-lock.json", indexURL).href
    });
    py.runPython("import sqlite3"); // bundled in verified Pyodide 314.0.8
    const archive = await fetch(new URL("./rules-core.zip", self.location.href));
    if (!archive.ok) throw new Error("Rules asset missing");
    py.FS.mkdirTree(SOURCE);
    py.FS.mkdirTree(PROFILE);
    py.unpackArchive(await archive.arrayBuffer(), "zip", {extractDir:SOURCE});
    if (saved) py.FS.writeFile(SQLITE_PATH, saved.bytes);
    // Constant source path only; no user strings evaluated as Python.
    py.runPython('import sys; sys.path.insert(0, "/cityboss/runtime")');
    const adapter = py.pyimport("android_rules_adapter");
    if (!adapter.open_rules(PROFILE)) throw new Error("Rules backend did not open");
    return CityBossRulesStorage.coordinator(adapter, () => py.FS.readFile(SQLITE_PATH), store, saved ? saved.revision : 0);
}
self.onmessage = async (event) => {
    const { id, payload } = event.data || {};
    if (!Number.isSafeInteger(id) || typeof payload !== "string") return;
    try {
        backend ||= boot();
        const rules = await backend;
        const reply = await rules.exchange(payload);
        self.postMessage({ id, payload:JSON.stringify(reply) });
    } catch (e) {
        console.error("City Boss offline rules worker initialization failed", e);
        self.postMessage({ id, payload:JSON.stringify({ok:false,web_error:e.code === "storage" ? "storage" : "backend"}) });
    }
};
