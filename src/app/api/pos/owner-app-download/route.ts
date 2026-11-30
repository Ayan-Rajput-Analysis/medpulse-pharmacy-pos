import { NextResponse } from "next/server";
import { connection } from "next/server";

export async function GET(request: Request) {
  await connection();
  const reqUrl = new URL(request.url);
  const targetOrigin =
    reqUrl.searchParams.get("origin")?.trim() || reqUrl.origin;
  const safeOrigin = targetOrigin.replace(/["'<>]/g, "");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="theme-color" content="#141519" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <title>MedPulse Owner App (APK / WebApp)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: #141519; color: #ffffff; min-height: 100dvh; display: flex; flex-direction: column; }
    #app-frame { display: flex; flex: 1; width: 100%; height: 100dvh; border: 0; background: #F4F6F2; }
  </style>
</head>
<body>
  <iframe id="app-frame" src="${safeOrigin}/mobile" allow="clipboard-read; clipboard-write" title="MedPulse Owner Mobile App"></iframe>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="MedPulse-Owner-Mobile-App.html"',
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
