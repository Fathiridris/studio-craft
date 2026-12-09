import { Suspense } from "react";
import ResetPasswordForm from "./Form";

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <main className="mx-auto max-w-md p-8">
      <Suspense fallback={<p>Memuat...</p>}>
        <ResetPasswordForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
