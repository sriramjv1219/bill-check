// What the browser says about the phone. Chrome on Android tells most of it. What it does not tell is left out.

type Told = Navigator & {
  deviceMemory?: number;
  userAgentData?: {
    getHighEntropyValues: (names: string[]) => Promise<{
      model?: string;
      platform?: string;
      platformVersion?: string;
      fullVersionList?: { brand: string; version: string }[];
    }>;
  };
  getBattery?: () => Promise<{ level: number }>;
  connection?: { effectiveType?: string; downlink?: number };
};

/** In percent. */
export const battery = async () => {
  const found = await (navigator as Told).getBattery?.().catch(() => null);
  return found ? Math.round(found.level * 100) : null;
};

export async function describePhone(): Promise<string[]> {
  const told = navigator as Told;
  const data = await told.userAgentData
    ?.getHighEntropyValues(["model", "platformVersion", "fullVersionList"])
    .catch(() => null);
  const browser = data?.fullVersionList?.find(
    ({ brand }) => !/not.?a.?brand|chromium/i.test(brand),
  );
  const { quota } = await navigator.storage.estimate().catch(() => ({
    quota: undefined,
  }));
  const level = await battery();
  return [
    `Model: ${data?.model || "not told"}`,
    `System: ${data?.platform ? `${data.platform} ${data.platformVersion}` : "not told"}`,
    `Browser: ${browser ? `${browser.brand} ${browser.version}` : "not told"}`,
    `Memory, as the browser rounds it: ${told.deviceMemory ? `${told.deviceMemory} GB` : "not told"}`,
    `Processor cores: ${told.hardwareConcurrency}`,
    `Space the browser may use: ${quota ? `${(quota / 1e9).toFixed(1)} GB` : "not told"}`,
    `Connection: ${told.connection?.effectiveType ?? "not told"}`,
    `Battery: ${level === null ? "not told" : `${level}%`}`,
    `Threads and memory can be measured: ${crossOriginIsolated ? "yes" : "no"}`,
    `Full browser name: ${told.userAgent}`,
  ];
}

type Measuring = Performance & {
  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
};

/** Asks again and again how much memory the page and its readers use. The browser answers when it suits it. */
export function watchMemory(tell: (bytes: number) => void): () => void {
  let on = true;
  void (async () => {
    const page = performance as Measuring;
    while (on && page.measureUserAgentSpecificMemory) {
      const found = await page
        .measureUserAgentSpecificMemory()
        .catch(() => null);
      if (!found) return;
      if (on) tell(found.bytes);
      await new Promise((done) => setTimeout(done, 1000));
    }
  })();
  return () => {
    on = false;
  };
}
