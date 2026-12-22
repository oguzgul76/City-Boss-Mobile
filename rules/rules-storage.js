
(function (root) {
    "use strict";
    const KEY = "journal-v1";
    function error(code) { const e = new Error(code); e.code = code; return e; }
    function openStore(factory) {
        return new Promise((resolve, reject) => {
            if (!factory) { reject(error("storage")); return; }
            const r = factory.open("CityBossRules_06882_Web", 1);
            r.onupgradeneeded = () => r.result.createObjectStore("saved");
            r.onerror = r.onblocked = () => reject(error("storage"));
            r.onsuccess = () => {
                const db = r.result;
                db.onversionchange = () => db.close();
                resolve({
                    read() {
                        return new Promise((done, fail) => {
                            const tx = db.transaction("saved", "readonly");
                            const q = tx.objectStore("saved").get(KEY);
                            tx.oncomplete = () => done(q.result || null);
                            tx.onerror = tx.onabort = () => fail(error("storage"));
                        });
                    },
                    compareAndPut(expected, bytes) {
                        return new Promise((done, fail) => {
                            let tx;
                            try { tx = db.transaction("saved", "readwrite", {durability:"strict"}); }
                            catch (e) {
                                if (!(e instanceof TypeError)) { fail(error("storage")); return; }
                                try { tx = db.transaction("saved", "readwrite"); }
                                catch (_) { fail(error("storage")); return; }
                            }
                            let reason = "storage";
                            let next;
                            tx.oncomplete = () => done(next);
                            tx.onerror = tx.onabort = () => fail(error(reason));
                            const store = tx.objectStore("saved");
                            const q = store.get(KEY);
                            q.onsuccess = () => {
                                const revision = q.result ? q.result.revision : 0;
                                if (revision !== expected || !Number.isSafeInteger(expected) ||
                                    expected < 0 || expected >= Number.MAX_SAFE_INTEGER) {
                                    reason = "stale";
                                    tx.abort();
                                    return;
                                }
                                next = expected + 1;
                                store.put({ revision:next, bytes }, KEY);
                            };
                        });
                    }
                });
            };
        });
    }
    const MUTATES = new Set(["new", "action", "pawn", "league_profile_set"]);
    const ALLOWED = new Set(["match_status","new","resume","action","pawn","league_profile_get","league_profile_set"]);
    function coordinator(adapter, snapshot, store, initialRevision) {
        let revision = initialRevision;
        let failed = "";
        let lane = Promise.resolve();
        function exchange(raw) {
            const work = lane.then(async () => {
                if (failed) return { ok:false, web_error:failed };
                if (typeof raw !== "string" || raw.length > 240000) return { ok:false, web_error:"request" };
                let req;
                try { req = JSON.parse(raw); }
                catch (_) { return { ok:false, web_error:"request" }; }
                if (!req || !ALLOWED.has(req.op)) return { ok:false, web_error:"unavailable" };
                if (!MUTATES.has(req.op)) {
                    try {
                        const current = await store.read();
                        if ((current ? current.revision : 0) !== revision) throw error("stale");
                    } catch (e) {
                        failed = e.code === "stale" ? "stale" : "storage";
                        return {ok:false, web_error:failed};
                    }
                }
                let reply;
                try { reply = JSON.parse(adapter.exchange(raw)); }
                catch (_) {
                    failed = "backend";
                    return { ok:false, web_error:failed };
                }
                if (!reply || typeof reply.ok !== "boolean") {
                    failed = "backend";
                    return { ok:false, web_error:failed };
                }
                if (reply.ok && MUTATES.has(req.op)) {
                    try {
                        const bytes = snapshot();
                        if (!ArrayBuffer.isView(bytes) || !bytes.byteLength ||
                            bytes.byteLength > 16 * 1024 * 1024) throw error("storage");
                        revision = await store.compareAndPut(revision, bytes);
                    } catch (e) {
                        failed = e.code === "stale" ? "stale" : "storage";
                        // Never publish the in-memory action after persistence failed,
                        // and never continue the worker from that divergent state.
                        return { ok:false, web_error:failed };
                    }
                }
                return reply;
            });
            lane = work.catch(() => {});
            return work;
        }
        return {exchange};
    }
    const api = {openStore, coordinator};
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.CityBossRulesStorage = api;
}(globalThis));
