import { Suspense } from "react";
import { connection } from "next/server";
import { getBuilderData } from "@/lib/queries";
import Builder from "./Builder";
import Link from "next/link";

async function BuilderLoader() {
  await connection();
  const data = await getBuilderData();
  return <Builder data={data} />;
}

export default function BuilderPage() {
  return (
    <main className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-block border border-foreground px-4 py-2 text-sm hover:bg-foreground hover:text-background"
        >
          ← Dashboard Utama
        </Link>
      </div>

      <Suspense fallback={<p>Memuat...</p>}>
        <BuilderLoader />
      </Suspense>
    </main>
  );
}