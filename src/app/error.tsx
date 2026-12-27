'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="mx-auto max-w-md p-8 text-center"><h1>This page did not load</h1><p className="my-3 text-muted">Check your connection and try again.</p><button className="btn" onClick={reset}>Try again</button></main>;
}
