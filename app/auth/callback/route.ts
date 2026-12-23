import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOfficer } from "@/lib/current-officer";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code)
    return NextResponse.redirect(new URL("/login?error=auth", request.url));

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("OAuth callback exchange failed", error);
    return NextResponse.redirect(new URL("/login?error=auth", request.url));
  }

  const officer = await getCurrentOfficer();
  const returnTo = request.nextUrl.searchParams.get("returnTo");
  const safeCheckIn =
    returnTo && /^\/check-in\/[0-9a-f-]{36}$/i.test(returnTo) ? returnTo : "/";
  return NextResponse.redirect(
    new URL(officer ? safeCheckIn : "/access-denied", request.url),
  );
}
