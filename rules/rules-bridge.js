
(function () {
    "use strict";
    const base = new URL(".", document.currentScript.src);
    let lane;
    let faultCode = "";
    let serial = 0;
    const pending = new Map();
    function wireError(code) { return JSON.stringify({ok:false,web_error:code}); }
    function failLane(code) {
        if (code !== "closed") faultCode = code;
        if (lane) lane.terminate();
        lane = null;
        for (const {callback, timer} of pending.values()) {
            clearTimeout(timer);
            callback(wireError(code));
        }
        pending.clear();
    }
    function ensureLane() {
        if (lane) return;
        lane = new Worker(new URL("rules-worker.js", base), {type:"module",name:"city-boss-offline-rules"});
        lane.onmessage = ({data}) => {
            const work = pending.get(data && data.id);
            if (!work) return;
            pending.delete(data.id);
            clearTimeout(work.timer);
            work.callback(typeof data.payload === "string" ? data.payload : wireError("backend"));
        };
        lane.onmessageerror = lane.onerror = () => failLane("backend");
    }
    window.CityBossWebRules = {
        prepare() {
            return new Promise((resolve, reject) => {
                this.request('{"op":"match_status"}', (raw) => {
                    try {
                        const state = JSON.parse(raw);
                        if (state.ok) resolve();
                        else reject(new Error(state.web_error || "backend"));
                    } catch (e) { reject(e); }
                });
            });
        },
        request(payload, callback) {
            if (typeof callback !== "function") return false;
            if (faultCode) { callback(wireError(faultCode)); return false; }
            try { ensureLane(); }
            catch (_) { callback(wireError("backend")); return false; }
            const id = ++serial;
            const timer = setTimeout(() => failLane("timeout"), 45000);
            pending.set(id, {callback, timer});
            try { lane.postMessage({id,payload}); }
            catch (_) { failLane("backend"); return false; }
            return true;
        },
        close() { failLane("closed"); faultCode = ""; }
    };
}());
