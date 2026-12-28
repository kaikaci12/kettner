function endpoint(value: string) {
  try {
    const url = new URL(value);
    if (!url.hostname || !["postgres:", "postgresql:"].includes(url.protocol)) throw new Error();
    return url.hostname.toLowerCase().replace(/\.$/, "").replace("-pooler.", ".");
  } catch {
    throw new Error("Refusing API tests because a database URL is invalid.");
  }
}

export function assertTestDatabase(testUrl: string, appUrl?: string) {
  const host = endpoint(testUrl);
  if (appUrl && (appUrl === testUrl || endpoint(appUrl) === host)) {
    throw new Error("Refusing API tests: TEST_DATABASE_URL matches DATABASE_URL or its host. Tests truncate tables. Use a separate disposable Neon branch.");
  }
  if (/(?:^|[._-])(?:prod(?:uction)?|live|main|primary|non[-_]?test|not[-_]?test)(?:[._-]|$)/.test(host)) {
    throw new Error("Refusing API tests: TEST_DATABASE_URL host has a non-test marker. Tests truncate tables. Use a disposable Neon branch.");
  }
}
