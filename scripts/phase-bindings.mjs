// Generate only private bindings for a dedicated pair. Hash the bearer
// locally. Omit the operator hash for a strictly observation-only deployment.
export function phaseBindings(protocol, media, reader, operator) {
  const valid = v => typeof v === "string" && /^[a-f0-9]{32}$/.test(v);
  const digest = v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
  if (!valid(protocol) || !valid(media) || protocol === media || !digest(reader) ||
      operator !== undefined && (!digest(operator) || reader === operator)) throw new Error("Invalid private scope");
  const player = role => "obl-crowd-" + role + "-" + protocol;
  const audio = role => "obl-media-" + role + "-" + media;
  const ns = (name, script_name, class_name) => ({ name, script_name, class_name });
  const service = (binding, service, entrypoint) => ({ binding, service, entrypoint });
  const control = (side, name) => [ns(side + "_CONTROL", name, "CrowdController"), ns(side + "_GUARD", name, "CrowdGuard")];
  return {
    name: player("operations"), main: "worker/src/phase-control.js", workers_dev: false, preview_urls: false,
    compatibility_date: "2026-10-02", limits: { cpu_ms: 30 },
    vars: { ENVIRONMENT: "crowd-staging", PROTOCOL_RUN: protocol, MEDIA_RUN: media,
      READER_HASH: reader, ...(operator && { OPERATOR_HASH: operator }) },
    durable_objects: { bindings: [...control("P", player("controller")), ...control("M", audio("controller")),
      ns("MACHINES", player("generator"), "GeneratorMachine"), ns("HOSTS", audio("hosts"), "CampaignHosts"),
      ns("ROOMS", player("room"), "CrowdRoom"), ns("REGISTRY", audio("registry"), "CrowdMediaRegistry")] },
    services: [service("P_CLEANUP", player("cleanup"), "CrowdCleanup"),
      service("M_CLEANUP", audio("cleanup"), "CrowdCleanup"), service("MOVE", player("movement"), "MovementControl"),
      ...(operator ? [service("GENERATORS", player("generator"), "GeneratorControl"),
        service("BROWSERS", audio("supervisor"), "BrowserControl")] : [])]
  };
}

export function loopbackBindings(protocol, media) {
  const control = phaseBindings(protocol, media, "0".repeat(64));
  return { name: "private-campaign-loopback", main: "worker/src/phase-loopback.js", workers_dev: false,
    preview_urls: false, compatibility_date: control.compatibility_date,
    services: [{ binding: "CONTROL", service: control.name, remote: true },
      { binding: "MACHINES", service: "obl-media-hosts-" + media, remote: true }] };
}
