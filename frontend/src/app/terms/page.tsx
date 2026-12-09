import type { Metadata } from "next";
import { Card, Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Terms and privacy",
  description: "How TravelPlanner uses your account data.",
};

/** ACC-01: the terms a new user accepts when registering. Static page. */
export default function TermsPage() {
  return (
    <Container size="md" className="py-8">
      <PageHeader title="Terms and privacy" description="Please read these before creating an account." />
      <Card className="space-y-4 text-sm leading-6 text-ink-700">
        <p>
          TravelPlanner is a university project. Payments run in Stripe test mode only: no real card is charged and no
          real money is moved.
        </p>
        <p>
          We store your name, email address, optional phone number and preferred currency to run your account, and
          your bookings, itineraries, posts and reviews so you can manage them. Your password is stored only as a
          secure hash.
        </p>
        <p>
          You can edit your profile at any time and deactivate your account from Password &amp; security. Content you
          made public stays visible and is shown as from a &ldquo;Deleted user&rdquo;.
        </p>
        <p>Please do not post offensive content; other users can report it and administrators may hide or remove it.</p>
      </Card>
    </Container>
  );
}
