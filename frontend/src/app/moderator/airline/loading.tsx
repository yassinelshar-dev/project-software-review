import { Container, LoadingState } from "@/components/ui";

export default function Loading() {
  return <Container className="py-8"><LoadingState label="Loading your airline..." /></Container>;
}
