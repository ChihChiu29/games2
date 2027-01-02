import ch1P1Url from '../assets/stories/ch1_p1.jpg';
import ch1P2Url from '../assets/stories/ch1_p2.jpg';
import ch1P3Url from '../assets/stories/ch1_p3.jpg';
import ch1P4Url from '../assets/stories/ch1_p4.jpg';

/**
 * Declarative Illustrated Cartoon-Book Stories (Overall Intro + Per-Chapter Intros).
 * Adding a new chapter story is pure data — drop in 4:3 Style #1 papercraft panel art
 * and add an entry here; StoryBookOverlay handles page-turning, bubbles, SFX, and skip.
 */
export const CHAPTER_STORIES = {
  chapter_1: {
    id: 'chapter_1',
    ribbonLabel: 'CHAPTER 1',
    title: 'Drowsy Afternoon',
    ctaLabel: "LET'S GO!",
    pages: [
      {
        id: 'ch1_p1',
        art: ch1P1Url,
        alt: 'Cato holds up a weekend checklist while Fatty sleeps on the sofa in a sunbeam',
        caption: 'SUNDAY, 2:00 PM',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: 'Okay Fatty, fresh afternoon! Jog, tidy up, or learn origami?',
      },
      {
        id: 'ch1_p2',
        art: ch1P2Url,
        alt: 'Sleeping Fatty lazily shoves Cato checklist off the cardboard coffee table',
        stamp: '*shove.*',
        sfx: 'click',
        speaker: 'FATTY',
        speakerAccent: 'teal',
        style: 'whisper',
        text: '...counter-offer: none of those.',
      },
      {
        id: 'ch1_p3',
        art: ch1P3Url,
        alt: 'Cato looks deadpan toward the kitchen snack cabinet while Fatty peeks one eye open',
        caption: 'NEGOTIATIONS...',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: '...fine. Sofa, snacks, and zero productivity?',
      },
      {
        id: 'ch1_p4',
        art: ch1P4Url,
        alt: 'Fatty springs upright wearing a paper napkin and holding a fork while Cato laughs',
        stamp: 'DEAL!',
        sfx: 'levelup',
        speaker: 'FATTY',
        speakerAccent: 'mustard',
        style: 'shout',
        text: "Now you're talking! Open the snack safe!",
      },
    ],
  },
};

export function getStoryById(storyId) {
  return CHAPTER_STORIES[storyId] || null;
}
