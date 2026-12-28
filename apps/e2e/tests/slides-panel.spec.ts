import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { EDITOR } from './support/urls';

/**
 * Slides, end to end, on the board kept in the browser: added with Alt+A,
 * renamed, put in another order by keyboard and by drag, the order kept
 * across a reload and taken back by an undo; shapes given entrances in the
 * Animations tab; then presented a screen and a step at a time, and left again;
 * speaker notes written under a slide, read while presenting and in the
 * presenter view; the board's presentation settings; and the deck downloaded
 * as a PDF and as a PowerPoint file.
 *
 * Needs only the editor running; nothing here signs in.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=slides
 */

test.describe.configure({ timeout: 60_000 });

const panel = (page: Page) => page.getByTestId('slides-panel');
const names = (page: Page) => panel(page).locator('li p').allTextContents();

test('adds, renames and reorders slides, and keeps the order', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // Three slides from the keyboard; the first opens the panel.
  await page.mouse.click(700, 650);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Alt+a');
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 2', 'Slide 3']);
  await expect(panel(page)).toContainText('3 slides');

  // A double-click on a name renames the frame.
  await panel(page).locator('li p').nth(1).dblclick();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Agenda');
  await page.keyboard.press('Enter');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Agenda', 'Slide 3']);

  // Alt+Up moves the focused slide earlier, and the cursor stays on it.
  const third = panel(page).getByRole('button', { name: 'Slide 3: Slide 3' });
  await third.focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 3', 'Agenda']);
  await expect(panel(page).getByRole('button', { name: 'Slide 2: Slide 3' })).toBeFocused();

  // A drag moves one too.
  const rows = panel(page).locator('li');
  const last = (await rows.nth(2).boundingBox())!;
  const first = (await rows.nth(0).boundingBox())!;
  await page.mouse.move(last.x + 80, last.y + 40);
  await page.mouse.down();
  await page.mouse.move(last.x + 80, last.y + 20, { steps: 3 });
  await page.mouse.move(first.x + 80, first.y + 8, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);

  // The order is the board's: it is there after a reload.
  await page.waitForTimeout(500);
  await page.reload();
  await page.mouse.click(700, 650);
  await page.keyboard.press('ControlOrMeta+/');
  await page.keyboard.type('Show or hide slides');
  await page.keyboard.press('Enter');
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);

  // An undo takes back a move, as one step.
  await page.mouse.click(700, 800);
  await panel(page).getByRole('button', { name: 'Slide 1: Agenda' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Agenda', 'Slide 3']);
  await page.mouse.click(700, 800);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);
});

test('shows how to make a slide on a board with none', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // The Slides button in the bar at the top right opens the panel, and is lit
  // while it is up.
  const button = page.getByTestId('slides-button');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page)).toContainText('No slides yet');
  await panel(page).getByRole('button', { name: 'Add slide' }).last().click();
  await expect.poll(() => names(page)).toEqual(['Slide 1']);
  // Pressed again, it puts the panel away.
  await button.click();
  await expect(panel(page)).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('adds a slide laid out ready to fill in, from the add button', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.getByTestId('slides-button').click();

  // Escape closes the menu with nothing added; the first tile is a blank slide.
  const layouts = page.getByTestId('slide-layouts');
  await page.getByTestId('slides-add').click();
  await expect(layouts.getByRole('button')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(layouts).toBeHidden();
  await expect(panel(page)).toContainText('No slides yet');
  await page.getByTestId('slides-add').click();
  await layouts.getByRole('button', { name: 'Blank' }).click();
  await expect(layouts).toBeHidden();
  await expect.poll(() => names(page)).toEqual(['Slide 1']);

  // A layout goes after it and is the slide showing.
  await page.getByTestId('slides-add').click();
  await layouts.getByRole('button', { name: 'Comparison' }).click();
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Comparison']);
  await expect(panel(page).getByRole('button', { name: 'Slide 2: Comparison' })).toHaveAttribute(
    'aria-current',
    'true',
  );

  // One undo takes the slide and everything on it away.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => names(page)).toEqual(['Slide 1']);
});

test('starts a deck from a template, after the slides already there', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.getByTestId('slides-button').click();
  await page.getByTestId('slides-start-template').click();

  // The window opens on the first deck, with every slide of it to see.
  const templates = page.getByTestId('slide-templates');
  await expect(templates.getByRole('radio', { name: /Project pitch/ })).toBeFocused();
  await expect(templates.getByRole('listitem')).toHaveCount(6);
  await page.keyboard.press('ArrowDown');
  await expect(templates.getByRole('radio', { name: /Weekly update/ })).toBeChecked();
  await expect(templates.getByRole('listitem')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(templates).toBeHidden();
  await expect(panel(page)).toContainText('No slides yet');

  // Used, its slides are on the board in order, and the first is showing.
  await page.getByTestId('slides-start-template').click();
  await templates.getByText('Weekly update').click();
  await page.getByTestId('slide-templates-use').click();
  await expect(templates).toBeHidden();
  const weekly = ['Title', 'Done', 'In progress', 'Blocked', 'Next week'];
  await expect.poll(() => names(page)).toEqual(weekly);
  await expect(panel(page).getByRole('button', { name: 'Slide 1: Title' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(panel(page).getByTestId('slide-notes')).not.toHaveValue('');

  // A second goes after the first, and one undo takes all of it away.
  await page.getByTestId('slides-templates').click();
  await templates.getByText('Lesson').click();
  await page.getByTestId('slide-templates-use').click();
  await expect.poll(async () => (await names(page)).slice(0, 5)).toEqual(weekly);
  await expect(panel(page)).toContainText('11 slides');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => names(page)).toEqual(weekly);

  // Presented, the second slide's things come in a press at a time.
  await page.getByTestId('slides-start').click();
  const counter = page.getByTestId('present-counter');
  await expect(counter).toHaveText('Slide 1 / 5');
  for (let press = 0; press < 5; press++) await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('Slide 2 / 5');
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('Slide 3 / 5');
});

test('presents the slides a screen at a time, and comes back to the last one shown', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.mouse.click(700, 650);
  for (let i = 0; i < 2; i++) await page.keyboard.press('Alt+a');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 2']);

  await page.getByTestId('slides-start').click();
  const counter = page.getByTestId('present-counter');
  await expect(counter).toHaveText('Slide 1 / 2');
  // The chrome is away and everything but the slide is dark.
  await expect(page.getByTestId('present-mask')).toBeVisible();
  await expect(page.getByTestId('slides-button')).toBeHidden();
  await expect(panel(page)).toBeHidden();
  await expect(page.getByTestId('present-previous')).toBeDisabled();

  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('Slide 2 / 2');
  await expect(page.getByTestId('present-next')).toBeDisabled();
  // Past the last slide there is nowhere to go.
  await page.keyboard.press('Space');
  await expect(counter).toHaveText('Slide 2 / 2');
  await page.getByTestId('present-previous').click();
  await expect(counter).toHaveText('Slide 1 / 2');
  await page.keyboard.press('End');
  await expect(counter).toHaveText('Slide 2 / 2');

  // Escape ends it, back in the editor on the slide that was showing.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('present-bar')).toBeHidden();
  await expect(page.getByTestId('present-mask')).toBeHidden();
  await expect(panel(page).getByRole('button', { name: 'Slide 2: Slide 2' })).toHaveAttribute(
    'aria-current',
    'true',
  );
});

test('brings shapes onto a slide in steps, as they were set in the Animations tab', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.mouse.click(700, 650);
  await page.keyboard.press('Alt+a');
  await expect.poll(() => names(page)).toEqual(['Slide 1']);
  // The board glides to the new slide; drawing before it has landed would put
  // the shapes somewhere off it on a slow machine.
  const zoom = page.locator('[data-zoom-panel]');
  await expect
    .poll(async () => {
      const before = await zoom.innerText();
      await page.waitForTimeout(250);
      return before === (await zoom.innerText());
    })
    .toBe(true);
  await page.getByTestId('slides-tab-animations').click();
  await expect(panel(page)).toContainText('Select shapes on this slide to animate them.');

  // A shape just drawn is selected, so each is given its effect as it is made:
  // left of where the style panel stands while a tool is picked.
  const draw = async (tool: string, from: [number, number], to: [number, number]) => {
    await page.keyboard.press(tool);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await expect(panel(page)).toContainText('1 shape selected');
  };
  await draw('r', [120, 200], [260, 300]);
  await page.getByTestId('animate-fade').click();
  await draw('c', [300, 200], [440, 300]);
  await page.getByTestId('animate-up').click();
  await draw('d', [480, 200], [620, 300]);
  await page.getByTestId('animate-up').click();
  const order = panel(page).getByTestId('animate-order').locator('li');
  await expect(order).toHaveText([
    /1\s*Rectangle\s*Fade in/,
    /2\s*Ellipse\s*Slide up/,
    /3\s*Diamond\s*Slide up/,
  ]);
  await expect(page.getByTestId('step-badge')).toHaveCount(3);

  // The diamond a step earlier: in with the ellipse.
  await order.nth(2).getByRole('button', { name: 'Earlier' }).click();
  await expect(order).toHaveText([/1\s*Rectangle/, /2\s*Ellipse/, /2\s*Diamond/]);

  // Presented, each press brings the next step in, then the slide is done.
  await page.getByTestId('animate-preview').click();
  const steps = page.getByTestId('present-steps');
  await expect(steps).toHaveAttribute('aria-label', 'Step 0 of 2');
  await page.keyboard.press('ArrowRight');
  await expect(steps).toHaveAttribute('aria-label', 'Step 1 of 2');
  await page.keyboard.press('ArrowRight');
  await expect(steps).toHaveAttribute('aria-label', 'Step 2 of 2');
  // Back takes the last step away again.
  await page.keyboard.press('ArrowLeft');
  await expect(steps).toHaveAttribute('aria-label', 'Step 1 of 2');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('present-bar')).toBeHidden();

  // A row picks its shape on the board, and None takes its entrance away.
  await order
    .nth(2)
    .getByRole('button', { name: /Diamond/ })
    .click();
  await expect(panel(page)).toContainText('1 shape selected');
  await page.getByTestId('animate-none').click();
  await expect(order).toHaveCount(2);
});

test('keeps speaker notes with a slide, for the presenter alone to read', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.mouse.click(700, 650);
  for (let i = 0; i < 2; i++) await page.keyboard.press('Alt+a');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 2']);

  // The slide added last is the one picked: its notes are under it.
  const notes = panel(page).getByTestId('slide-notes');
  await expect(notes).toHaveCount(1);
  await notes.click();
  await page.keyboard.type('Thank everyone for coming.');
  // A press on the board lets go of the notes, and its keys are the board's again.
  await page.mouse.click(700, 120);
  await expect(notes).not.toBeFocused();
  await page.keyboard.press('Escape');

  // Another slide picked: the one with notes says so.
  await panel(page).getByRole('button', { name: 'Slide 1: Slide 1' }).click();
  await expect(panel(page).getByTestId('slide-has-notes')).toHaveCount(1);

  // The notes are the board's: there after a reload.
  await page.waitForTimeout(500);
  await page.reload();
  await page.mouse.click(700, 650);
  await page.keyboard.press('ControlOrMeta+/');
  await page.keyboard.type('Show or hide slides');
  await page.keyboard.press('Enter');
  await panel(page).getByRole('button', { name: 'Slide 2: Slide 2' }).click();
  await expect(panel(page).getByTestId('slide-notes')).toHaveValue('Thank everyone for coming.');

  // Presenting, N puts up the notes for the slide on screen, and takes them away.
  await page.getByTestId('slides-start').click();
  const counter = page.getByTestId('present-counter');
  await expect(counter).toHaveText('Slide 1 / 2');
  await page.keyboard.press('n');
  const card = page.getByTestId('present-notes');
  await expect(card).toContainText('No notes for this slide.');
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('Slide 2 / 2');
  await expect(card).toContainText('Thank everyone for coming.');
  await page.keyboard.press('n');
  await expect(card).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('present-bar')).toBeHidden();

  // The presenter view, beside the slide in the same window and in step with it.
  await page.getByTestId('slides-start').click();
  await expect(counter).toHaveText('Slide 1 / 2');
  // It is in the settings menu, which stays open for the next switch.
  const toggleView = async () => {
    await page.getByTestId('present-settings-button').click();
    await page.getByTestId('present-view-item').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('present-settings')).toBeHidden();
  };
  await toggleView();
  const view = page.getByTestId('presenter-view');
  await expect(view).toBeVisible();
  await expect(view.getByTestId('presenter-counter')).toHaveText('Slide 1 / 2');
  await expect(view.getByTestId('presenter-next-label')).toHaveText('Next slide');
  await expect(view.getByTestId('presenter-timer')).toHaveText(/^\d+:\d\d$/);
  // The bar keeps to the slide, clear of the view.
  const bar = await page.getByTestId('present-bar').boundingBox();
  const side = await view.boundingBox();
  expect(bar!.x + bar!.width).toBeLessThan(side!.x);
  // The keys turn the pages under it.
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('Slide 2 / 2');
  await expect(view.getByTestId('presenter-counter')).toHaveText('Slide 2 / 2');
  await expect(view.getByTestId('presenter-notes')).toHaveText('Thank everyone for coming.');
  await expect(view).toContainText("That's the last slide.");
  // The notes are in the view, so the card and its button are away.
  await expect(page.getByTestId('present-notes-button')).toHaveCount(0);

  // Closed, the slide has the screen again and the notes button is back.
  await view.getByTestId('presenter-close').click();
  await expect(view).toBeHidden();
  await expect(page.getByTestId('present-notes-button')).toBeVisible();

  // With the settings menu still open over it, the view answers the pointer as
  // ever: its cross lights up under it, and one press closes both.
  const gear = page.getByTestId('present-settings-button');
  const menu = page.getByTestId('present-settings');
  await gear.click();
  await page.getByTestId('present-view-item').click();
  await expect(menu).toBeVisible();
  const cross = view.getByTestId('presenter-close');
  const ground = () => cross.evaluate((el) => getComputedStyle(el).backgroundColor);
  const resting = await ground();
  const at = (await cross.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await expect.poll(ground).not.toBe(resting);
  await page.mouse.down();
  await page.mouse.up();
  await expect(view).toBeHidden();
  await expect(menu).toBeHidden();
  // The gear still closes its own menu.
  await gear.click();
  await expect(menu).toBeVisible();
  await gear.click();
  await expect(menu).toBeHidden();

  // Up again, it goes with the presentation, and isn't up at the next start.
  await toggleView();
  await expect(view).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('present-bar')).toBeHidden();
  await page.getByTestId('slides-start').click();
  await expect(counter).toHaveText('Slide 1 / 2');
  await expect(view).toHaveCount(0);
});

test('keeps how the slides are presented with the board', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // Two slides of different shapes, drawn as frames: a square and a wide one.
  await page.keyboard.press('f');
  await page.mouse.move(260, 220);
  await page.mouse.down();
  await page.mouse.move(460, 420, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('f');
  await page.mouse.move(560, 220);
  await page.mouse.down();
  await page.mouse.move(960, 445, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+/');
  await page.keyboard.type('Show or hide slides');
  await page.keyboard.press('Enter');
  await expect(panel(page).locator('li')).toHaveCount(2);
  const [firstName, secondName] = await names(page);

  await page.getByTestId('slides-start').click();
  const counter = page.getByTestId('present-counter');
  await expect(counter).toHaveText('Slide 1 / 2');

  // The settings, from the gear: the glide on and the rest off, to begin with.
  await page.getByTestId('present-settings-button').click();
  const menu = page.getByTestId('present-settings');
  const animate = page.getByTestId('present-setting-animate');
  const title = page.getByTestId('present-setting-title');
  await expect(animate).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('present-setting-cursor')).toHaveAttribute('aria-checked', 'false');
  await expect(title).toHaveAttribute('aria-checked', 'false');
  // The arrows move through the menu, not the slides, and Escape closes it,
  // not the presentation.
  await page.keyboard.press('ArrowDown');
  await expect(counter).toHaveText('Slide 1 / 2');
  await title.click();
  await animate.click();
  await expect(title).toHaveAttribute('aria-checked', 'true');
  await expect(animate).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.getByTestId('present-bar')).toBeVisible();

  // The slide's name on it.
  const shown = page.getByTestId('present-title');
  await expect(shown).toHaveText(firstName!);

  // Without the glide, the next slide is there at once: the window onto the
  // board is its shape two frames after the key, as it is once all is still.
  const widthNow = () =>
    page.getByTestId('present-mask').evaluate((el) => el.getBoundingClientRect().width);
  const before = await widthNow();
  const jumped = await page.evaluate(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return document.querySelector('[data-testid="present-mask"]')!.getBoundingClientRect().width;
  });
  await expect(counter).toHaveText('Slide 2 / 2');
  await expect(shown).toHaveText(secondName!);
  await page.waitForTimeout(800);
  expect(Math.abs(before - (await widthNow()))).toBeGreaterThan(50);
  expect(jumped).toBeCloseTo(await widthNow(), 0);

  // Kept with the board: there after a reload.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.reload();
  await page.mouse.click(700, 650);
  await page.keyboard.press('ControlOrMeta+/');
  await page.keyboard.type('Show or hide slides');
  await page.keyboard.press('Enter');
  await page.getByTestId('slides-start').click();
  await expect(counter).toHaveText('Slide 1 / 2');
  await expect(shown).toHaveText(firstName!);
  await page.getByTestId('present-settings-button').click();
  await expect(animate).toHaveAttribute('aria-checked', 'false');
  await expect(title).toHaveAttribute('aria-checked', 'true');
});

test('downloads the slides as a PDF and as a PowerPoint file', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.mouse.click(700, 650);
  for (let i = 0; i < 2; i++) await page.keyboard.press('Alt+a');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 2']);
  // Notes on the second slide, for PowerPoint's own notes.
  await panel(page).getByTestId('slide-notes').click();
  await page.keyboard.type('Thank everyone for coming.');
  await page.mouse.click(700, 120);

  await page.getByTestId('slides-start').click();
  await expect(page.getByTestId('present-counter')).toHaveText('Slide 1 / 2');
  const download = async (testId: string) => {
    await page.getByTestId('present-settings-button').click();
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId(testId).click(),
    ]);
    // Downloading leaves the presentation as it was.
    await expect(page.getByTestId('present-settings')).toBeHidden();
    await expect(page.getByTestId('present-counter')).toHaveText('Slide 1 / 2');
    return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
  };

  // A page a slide.
  const pdf = await download('present-download-pdf');
  expect(pdf.name).toMatch(/\.pdf$/);
  const pdfText = pdf.bytes.toString('latin1');
  expect(pdfText.startsWith('%PDF-')).toBe(true);
  expect(pdfText.match(/\/Type \/Page\b/g)).toHaveLength(2);

  // A slide a slide, with the notes where PowerPoint keeps them.
  const pptx = await download('present-download-pptx');
  expect(pptx.name).toMatch(/\.pptx$/);
  const pptxText = pptx.bytes.toString('latin1');
  expect(pptxText.startsWith('PK')).toBe(true);
  expect(pptxText).toContain('ppt/slides/slide2.xml');
  expect(pptxText).not.toContain('ppt/slides/slide3.xml');
  expect(pptxText).toContain('ppt/notesSlides/');
  expect(pptxText).toContain('Thank everyone for coming.');
});
