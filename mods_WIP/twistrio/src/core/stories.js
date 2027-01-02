import ch1P1Url from '../assets/stories/ch1_p1.jpg';
import ch1P2Url from '../assets/stories/ch1_p2.jpg';
import ch1P3Url from '../assets/stories/ch1_p3.jpg';
import ch1P4Url from '../assets/stories/ch1_p4.jpg';
import ch2P1Url from '../assets/stories/ch2_p1.jpg';
import ch2P2Url from '../assets/stories/ch2_p2.jpg';
import ch2P3Url from '../assets/stories/ch2_p3.jpg';
import ch2P4Url from '../assets/stories/ch2_p4.jpg';
import ch3P1Url from '../assets/stories/ch3_p1.jpg';
import ch3P2Url from '../assets/stories/ch3_p2.jpg';
import ch3P3Url from '../assets/stories/ch3_p3.jpg';
import ch3P4Url from '../assets/stories/ch3_p4.jpg';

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
  chapter_2: {
    id: 'chapter_2',
    ribbonLabel: 'CHAPTER 2',
    title: 'Spooky Sunday Night',
    ctaLabel: 'GHOST HUNT!',
    pages: [
      {
        id: 'ch2_p1',
        art: ch2P1Url,
        alt: 'Stormy night power outage as Cato holds a glowing paper lantern and Fatty clutches a cushion on the sofa',
        caption: 'SUNDAY, 9:30 PM',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: 'Whoa, power just went out! Good thing I kept the paper lantern ready.',
      },
      {
        id: 'ch2_p2',
        art: ch2P2Url,
        alt: 'A mischievous glowing teal paper ghost floats past the hallway window carrying Fatty cookie jar toward the haunted attic',
        stamp: '*yoink!*',
        sfx: 'click',
        speaker: 'GHOST',
        speakerAccent: 'teal',
        style: 'whisper',
        text: 'Hehehe... midnight cookies belong to the attic now!',
      },
      {
        id: 'ch2_p3',
        art: ch2P3Url,
        alt: 'Cato grins excitedly at the cobwebbed attic doorway with her lantern while Fatty trembles behind her',
        caption: 'CREAKY ATTIC...',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: 'Ooh, a real haunted attic! Ready for a ghost hunt, Fatty?',
      },
      {
        id: 'ch2_p4',
        art: ch2P4Url,
        alt: 'Fatty charges heroically with a papercraft broom while Cato cheers and the cheeky ghost waves the cookie jar in the window',
        stamp: 'CHARGE!',
        sfx: 'levelup',
        speaker: 'FATTY',
        speakerAccent: 'mustard',
        style: 'shout',
        text: 'NOBODY STEALS MY COOKIES! FORWARD!!',
      },
    ],
  },
  chapter_3: {
    id: 'chapter_3',
    ribbonLabel: 'CHAPTER 3',
    title: 'After the Storm',
    ctaLabel: "LET'S BUILD!",
    pages: [
      {
        id: 'ch3_p1',
        art: ch3P1Url,
        alt: 'Cato and Fatty look surprised at their storm-damaged crooked backyard wooden fence and tipped flowerpot on Monday morning',
        caption: 'MONDAY, 8:00 AM',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: 'Phew, we got the cookies back... wait — look what the storm did to our fence!',
      },
      {
        id: 'ch3_p2',
        art: ch3P2Url,
        alt: 'Fatty dramatically flops belly-down over a leaning cardboard fence plank next to a paper puddle',
        stamp: '*flop.*',
        sfx: 'click',
        speaker: 'FATTY',
        speakerAccent: 'teal',
        style: 'whisper',
        text: 'Tragic. Completely unfixable. Guess we have to nap all day...',
      },
      {
        id: 'ch3_p3',
        art: ch3P3Url,
        alt: 'Cato opens a coral papercraft toolbox full of hammer, brass nails, and blueprint as Fatty peeks one curious eye open',
        caption: 'TOOLBOX TIME!',
        sfx: 'paper',
        speaker: 'CATO',
        speakerAccent: 'coral',
        text: 'Nice try! Look what I brought out from the workshop.',
      },
      {
        id: 'ch3_p4',
        art: ch3P4Url,
        alt: 'Fatty wears a folded paper carpenter hat and raises a wooden hammer with sparkling eyes while Cato cheers with a blueprint and brass nail',
        stamp: 'BUILD IT!',
        sfx: 'levelup',
        speaker: 'FATTY',
        speakerAccent: 'mustard',
        style: 'shout',
        text: 'Ooh, shiny brass nails! Stand back — we are building it BETTER!',
      },
    ],
  },
};

export function getStoryById(storyId) {
  return CHAPTER_STORIES[storyId] || null;
}
