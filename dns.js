import { Resolver } from "node:dns/promises";

// Looks up destination names with DNS over HTTPS, so the network this server
// is on cannot read them. The servers are IP addresses because looking up a
// DNS server's own name would need unencrypted DNS. There is no automatic
// fallback to unencrypted DNS. ez2wisp and NightShift share this file.
const DEFAULT = "https://1.1.1.1/dns-query,https://1.0.0.1/dns-query";
const BLOCKED = "Encrypted DNS is not answering, so sites will not load. Check the internet connection. If this network blocks it, set WISP_DNS_SERVERS=1.1.1.1,1.0.0.1 to use regular DNS, which the network can read.";
const TYPES = { A: 1, AAAA: 28 };
const NO_SUCH_NAME = 3;

const isHttps = value => URL.canParse(value) && new URL(value).protocol === "https:";

export function createDns(setting, { fetch = globalThis.fetch, onChange = () => {} } = {}) {
  const servers = (setting?.trim() || DEFAULT).split(",").map(value => value.trim()).filter(Boolean);
  const encrypted = servers.length > 0 && servers.every(isHttps);
  return encrypted ? encryptedDns(servers, fetch, onChange) : regularDns(servers);
}

function regularDns(servers) {
  const resolver = new Resolver();
  try {
    if (!servers.length) throw new Error("no servers");
    resolver.setServers(servers);
  } catch {
    throw new Error("WISP_DNS_SERVERS must be a list of https:// addresses, or a list of IP addresses for regular DNS. The two cannot be mixed.");
  }
  return {
    encrypted: false,
    problem: "",
    async lookup(hostname) {
      const [address] = await resolver.resolve4(hostname).catch(() => resolver.resolve6(hostname));
      if (!address) throw new Error(`Could not find ${hostname}`);
      return address;
    },
  };
}

function encryptedDns(servers, fetch, onChange) {
  let preferred = 0;

  function setProblem(text) {
    if (dns.problem === text) return;
    dns.problem = text;
    onChange(text);
  }

  async function ask(hostname, type) {
    let answered = false;
    const first = preferred;
    for (let step = 0; step < servers.length; step++) {
      const index = (first + step) % servers.length;
      const url = new URL(servers[index]);
      url.searchParams.set("name", hostname);
      url.searchParams.set("type", type);
      let reply;
      try {
        const response = await fetch(url, {
          headers: { accept: "application/dns-json" },
          redirect: "error",
          signal: AbortSignal.timeout(4000),
        });
        reply = await response.json();
        if (!response.ok || !Number.isInteger(reply?.Status)) continue;
      } catch {
        continue;
      }
      answered = true;
      preferred = index;
      setProblem("");
      if (reply.Status === 0 || reply.Status === NO_SUCH_NAME) return reply;
    }
    if (answered) throw new Error(`Could not find ${hostname}`);
    setProblem(BLOCKED);
    throw new Error(BLOCKED);
  }

  const dns = {
    encrypted: true,
    problem: "",
    async lookup(hostname) {
      for (const type of ["A", "AAAA"]) {
        const { Answer = [], Status } = await ask(hostname, type);
        const found = Answer.find(entry => entry.type === TYPES[type]);
        if (found) return found.data;
        if (Status === NO_SUCH_NAME) break;
      }
      throw new Error(`Could not find ${hostname}`);
    },
  };
  return dns;
}
