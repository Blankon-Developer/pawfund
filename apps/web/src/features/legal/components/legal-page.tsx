import { MainContainer } from "@/components/main-container"
import { H1, Text } from "@/components/typography"

type LegalPageProps = {
  title: string
  children: React.ReactNode
}

/** Marks a fact that the team still has to fill in. */
function Placeholder({ children }: { children: string }) {
  return <mark className="rounded px-1">[{children}]</mark>
}

function LegalSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2 [&_li]:ml-5 [&_li]:list-disc">
      <h2 className="text-lg leading-snug font-bold">{title}</h2>
      {children}
    </section>
  )
}

function LegalPage({ title, children }: LegalPageProps) {
  return (
    <MainContainer className="mt-6 max-w-3xl space-y-8 pb-16">
      <header className="space-y-3">
        <H1>{title}</H1>
        <p
          role="note"
          className="rounded-2xl bg-card px-4 py-3 text-sm font-medium"
        >
          This is a draft that has not been reviewed yet. Marked text is still
          to be filled in.
        </p>
        <Text variant={"caption"}>
          Effective date: <Placeholder>date</Placeholder>
        </Text>
      </header>
      {children}
    </MainContainer>
  )
}

export { LegalPage, LegalSection, Placeholder }
