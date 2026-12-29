"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { check } from "@/lib/check/browser";
import { describePhone } from "@/lib/phone-tests/device";
import {
  all,
  asText,
  nameOf,
  reportOf,
  verdict,
} from "@/lib/phone-tests/results";
import { newRun, type Run, type TestId } from "@/lib/phone-tests/run";
import { measureSpeed, ways, type Way } from "@/lib/phone-tests/speed";
import {
  end,
  erase,
  load,
  mark,
  read,
  save,
  stored,
  subscribe,
} from "@/lib/phone-tests/storage";
import { tests } from "@/lib/phone-tests/tests";

// The page for the tests on a real phone (S35). It is for the founder, not for families.

/** Begins with nothing on the phone, as for a new family. The recorder takes over on the next page. */
async function start(test: TestId) {
  save({ current: newRun(test, Date.now()) });
  mark(true);
  if (tests[test].firstDownload)
    for (const name of await caches.keys()) await caches.delete(name);
  await check.discard();
}

/** Ends a test that the phone or a tap interrupted, together with its bill. */
async function endOpen(run: Run) {
  end(run);
  await check.discard();
  location.replace("/phone-test");
}

export function PhoneTests() {
  const results = read(useSyncExternalStore(subscribe, stored, () => ""));
  const [phone, setPhone] = useState<string[]>([]);
  const [now, setNow] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    void describePhone().then(setPhone);
  }, []);
  const chooser = useRef<HTMLInputElement>(null);
  const isBusy = now !== null || results.current !== null;
  const found = all(results);
  const text = asText(results, phone);

  /** Reads the same pages in each way, one way after the other. */
  const measure = async (
    all: (Pick<Way, "threads"> & Partial<Way>)[],
    photos: File[] | null = null,
    count?: number,
  ) => {
    setNow("Starting");
    const lock = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      for (const way of all) {
        const measured = await measureSpeed(way, setNow, photos, count);
        save({ speed: [...load().speed, measured] });
      }
    } finally {
      setNow(null);
      void lock?.release();
    }
  };
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setCopied("Copied. Paste it into a message."),
      () => setCopied("Copying did not work. Press on the text and copy it."),
    );

  return (
    <main className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-6">
      <h1 className="text-2xl font-bold">Phone tests</h1>
      <p>
        Use only made-up bills here. The results hold times and what the browser
        says about this phone, and nothing of a bill. They stay on this phone
        until you copy them.
      </p>

      {results.current && (
        <section
          role="alert"
          className="grid gap-3 rounded-lg border bg-muted p-4"
        >
          <h2 className="text-lg font-bold">
            Still on: {tests[results.current.test].name}
          </h2>
          <p>This test was not ended with Finish. What it measured is kept.</p>
          <Button size="touch" onClick={() => location.replace("/check")}>
            Go on with it
          </Button>
          <Button
            size="touch"
            variant="outline"
            onClick={() => void endOpen(results.current!)}
          >
            End it and show its result
          </Button>
        </section>
      )}

      <Card name="Speed" criterion="S35.1" time="about 5 minutes">
        <p>
          The phone draws 5 made-up pages and reads them with 1 thread, then
          with 4. Stay on this page until both are done.
        </p>
        <Button
          size="touch"
          disabled={isBusy}
          onClick={() => void measure([{ threads: 1 }, { threads: 4 }])}
        >
          Start: Speed
        </Button>
        <Now>{now}</Now>
      </Card>

      <Card
        name="Faster ways"
        criterion="S35.1"
        time="about 2 minutes for each photo"
      >
        <p>
          The phone reads the same pages in 4 ways: with 1 thread and with 4,
          first with one reader after the other, then with both at once. The app
          now reads in the first way. Choose 3 photos of printed made-up pages
          if you have them. Stay on this page until all 4 are done.
        </p>
        <input
          ref={chooser}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-label="Photos for: Faster ways"
          onChange={({ target }) => {
            const photos = [...(target.files ?? [])].slice(0, mostPhotos);
            target.value = "";
            if (photos.length) void measure(ways, photos);
          }}
        />
        <Button
          size="touch"
          disabled={isBusy}
          onClick={() => chooser.current?.click()}
        >
          Start: Faster ways, with my photos
        </Button>
        <Button
          size="touch"
          variant="outline"
          disabled={isBusy}
          onClick={() => void measure(ways, null, 3)}
        >
          Start: Faster ways, with made-up pages
        </Button>
        <Now>{now}</Now>
      </Card>

      {(Object.keys(tests) as TestId[]).map((id) => {
        const { name, criterion, time, steps } = tests[id];
        return (
          <Card key={id} name={name} criterion={criterion} time={time}>
            <ol className="grid list-decimal gap-1.5 pl-5">
              <li>Tap Start, then go through the app as a family would.</li>
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <Button
              size="touch"
              variant="outline"
              disabled={isBusy}
              onClick={() => void start(id)}
            >
              Start: {name}
            </Button>
          </Card>
        );
      })}

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Results</h2>
        {!found.length && <p>Nothing was measured yet.</p>}
        {found.map((one) => {
          const { lines, marks } = reportOf(one);
          return (
            <section
              key={one.at}
              className="grid gap-1 rounded-lg border p-4 wrap-anywhere"
            >
              <h3 className="font-bold">{nameOf(one)}</h3>
              {marks.map((mark) => (
                <p key={mark.text}>
                  <strong>{verdict(mark)}</strong> {mark.id}: {mark.text}
                </p>
              ))}
              {lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </section>
          );
        })}
        <Button size="touch" onClick={copy}>
          Copy all results
        </Button>
        <p role="status" className="font-semibold empty:hidden">
          {copied}
        </p>
        <details>
          <summary className="min-h-11 py-2">The text that is copied</summary>
          <pre className="rounded-lg bg-muted p-3 text-sm wrap-anywhere whitespace-pre-wrap">
            {text}
          </pre>
        </details>
        {found.length > 0 && (
          <Button size="touch" variant="outline" onClick={erase}>
            Erase these results
          </Button>
        )}
      </section>
    </main>
  );
}

/** More photos would take longer than anybody wants to hold a phone. */
const mostPhotos = 5;

const Now = ({ children }: { children: string | null }) => (
  <p role="status" className="font-semibold empty:hidden">
    {children}
  </p>
);

function Card({
  name,
  criterion,
  time,
  children,
}: {
  name: string;
  criterion: string;
  time: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3 rounded-lg border p-4">
      <h2 className="text-lg font-bold">{name}</h2>
      <p className="text-muted-foreground">
        {criterion}, {time}
      </p>
      {children}
    </section>
  );
}
