import Link from "next/link";

export const metadata = {
  title: "Bookers SSO 테스트 | AI 도서추천",
  description: "POST / 로 세션 저장 후 홈에서 상세 링크가 loginSso로 분기",
};

const DEFAULTS = {
  requestCode: "0000000488",
  requestId: "net75jin",
};

export default function BookersSsoTestPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-4 py-10 text-[var(--foreground)]">
      <header className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">
          Bookers SSO — POST / 테스트
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          폼에는 <strong>requestCode</strong>, <strong>requestId</strong>만
          입력합니다. 서버가 쿠키에 저장한 뒤 홈으로 돌아가며, 책 상세 링크(
          <code className="rounded bg-neutral-100 px-1 py-0.5 text-xs dark:bg-neutral-800">
            /sso/go
          </code>
          )에서 Bookers로{" "}
          <strong>requestCode</strong>, <strong>requestId</strong>,{" "}
          <strong>requestName</strong> 세 필드만 POST합니다.
        </p>
      </header>

      <form
        action="/"
        method="post"
        className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950"
      >
        <Field
          name="requestCode"
          label="requestCode"
          defaultValue={DEFAULTS.requestCode}
          required
        />
        <Field
          name="requestId"
          label="requestId"
          defaultValue={DEFAULTS.requestId}
          required
        />
        <p className="text-xs text-neutral-500 dark:text-neutral-500">
          Bookers로는 <code className="text-xs">requestName</code>까지 함께
          POST합니다. 폼에는 두 값만 두었을 때는{" "}
          <code className="text-xs">BOOKERS_DEFAULT_REQUEST_NAME</code> 환경변수
          또는 <code className="text-xs">POST /</code> 본문의 requestName으로
          채울 수 있습니다.
        </p>

        <button
          type="submit"
          className="mt-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
        >
          POST / (세션 저장 후 홈으로)
        </button>
      </form>

      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        <Link
          href="/"
          className="underline underline-offset-2 hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          ← 홈으로
        </Link>
      </p>
    </main>
  );
}

function Field({ name, label, defaultValue, required }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-neutral-800 dark:text-neutral-200">
        {label}
        {required ? (
          <span className="text-red-600 dark:text-red-400"> *</span>
        ) : null}
      </span>
      <input
        name={name}
        defaultValue={defaultValue}
        required={required}
        autoComplete="off"
        className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900 outline-none ring-offset-2 focus:border-neutral-500 focus:ring-2 focus:ring-neutral-400 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
      />
    </label>
  );
}
