import { Suspense } from "react";
import LupaPasswordForm from "./Form";

export default function LupaPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  return (
    <main className="mx-auto max-w-md p-8">
      <Suspense fallback={<p>Memuat...</p>}>
        <LupaPasswordForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
