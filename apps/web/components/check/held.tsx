/** F4 S64.3: buttons about pages that were not read do nothing while an added page is read, so they cannot be tapped. */
export function Held({
  when,
  children,
}: {
  when: boolean;
  children: React.ReactNode;
}) {
  return (
    <fieldset disabled={when} className="contents">
      {children}
    </fieldset>
  );
}
