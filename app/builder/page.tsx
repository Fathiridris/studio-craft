import { Suspense } from "react";
import { connection } from "next/server";
import { getBuilderData } from "@/lib/queries";
import Builder from "./Builder";

async function BuilderLoader() {
  await connection();
  const data = await getBuilderData();
  return <Builder data={data} />;
}

export default function BuilderPage() {
  return (
    <main className="mx-auto max-w-6xl p-4 md:p-8">
      <Suspense fallback={<p>Memuat...</p>}>
        <BuilderLoader />
      </Suspense>
    </main>
  );
}