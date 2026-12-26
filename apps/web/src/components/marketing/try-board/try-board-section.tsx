import { cn } from '@/lib/utils';
import { SECTION_TYPE } from '../sections/section-type';
import { TryBoard } from './try-board';

/**
 * A board to draw on, on the page itself: the first thing under the hero, so
 * whoever is deciding about a whiteboard can use one before reading on.
 *
 * On the landing page.
 */
export function TryBoardSection({ id, className }: { id?: string; className?: string }) {
  return (
    <section
      id={id}
      className={cn(
        '@container bg-[#09090b] py-24 text-[#fafafa] antialiased',
        SECTION_TYPE,
        className,
      )}
    >
      <div className="mx-auto w-full max-w-5xl px-6 xl:px-0">
        <div className="max-w-xl" data-reveal="children">
          <p className="text-sm font-medium text-[#4d84fd]">Try it now</p>
          <h2
            data-split
            className="mt-3 text-3xl font-semibold tracking-tight text-balance @4xl:text-4xl"
          >
            Go on, draw something
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#9f9fa9]">
            This board works right here on the page. No account, nothing to install.
          </p>
        </div>
        <TryBoard />
      </div>
    </section>
  );
}
