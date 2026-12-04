import Image from 'next/image'

export interface ContactPerson {
  role: string
  name: string
  phone: string
  viberNumber: string
  photo: string
}

interface ContactListProps {
  people: ContactPerson[]
}

/**
 * Contact rows shared by the sales and claims sections: portrait in a borderless
 * pale-gold circle, 16px name and phone on separate lines, tertiary Viber action.
 */
export function ContactList({ people }: ContactListProps) {
  return (
    <ul className="mt-4 divide-y divide-border-light border-y border-border-light dark:divide-border-dark dark:border-border-dark">
      {people.map((person) => (
        <li
          key={person.name}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
        >
          <div className="flex items-center gap-3">
            <Image
              src={person.photo}
              alt=""
              width={112}
              height={112}
              className="size-28 shrink-0 rounded-full bg-brand-gold-pale object-cover"
            />
            <div>
              <h4 className="font-semibold text-brand-primary dark:text-brand-sage">{person.role}</h4>
              <p className="mt-1 text-base leading-6 text-[#333333] dark:text-text-sub-dark">
                {person.name}
                <span className="block">{person.phone}</span>
              </p>
            </div>
          </div>
          <a
            href={`viber://chat?number=${person.viberNumber}`}
            aria-label={`Chat with ${person.name} via Viber`}
            className="ml-auto inline-flex min-h-11 items-center justify-center rounded-md border border-transparent bg-transparent px-4 py-2 text-sm font-semibold text-brand-primary hover:bg-subtle-light active:bg-brand-sage focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary dark:text-white dark:hover:bg-subtle-dark dark:active:bg-border-dark dark:focus-visible:outline-white"
          >
            Chat via Viber
          </a>
        </li>
      ))}
    </ul>
  )
}
