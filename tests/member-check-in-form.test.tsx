import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import MemberCheckInForm, {
  CheckInConfirmation,
} from "@/app/check-in/[token]/member-check-in-form";

vi.mock("@/app/check-in/[token]/actions", () => ({
  submitMemberCheckIn: vi.fn(),
}));

it("keeps Member details out of the URL before hydration", () => {
  const html = renderToStaticMarkup(<MemberCheckInForm token="test" />);
  expect(html).toMatch(/<form[^>]*method="post"/i);
});

it("opens the Officer's Event even outside the current period", () => {
  const html = renderToStaticMarkup(<CheckInConfirmation eventId={123} />);
  expect(html).toContain('href="/events/123?period=none"');
  expect(renderToStaticMarkup(<CheckInConfirmation />)).not.toContain(
    "/events/",
  );
});
