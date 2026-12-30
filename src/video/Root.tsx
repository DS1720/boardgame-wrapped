import { Composition, Still } from 'remotion';
import { Square, SQUARE, type SquareProps } from './Square';
import { Wrapped, type WrappedProps } from './Wrapped';
import { VIDEO } from './config';
import { DEFAULT_BPM, EMPTY_DURATION_FRAMES, planTimeline } from './timeline';

/**
 * The video's length is a property of the data, not a constant: a player
 * missing an optional stat gets a shorter video, with no gap where the slide
 * would have been. `calculateMetadata` is what lets the composition's duration
 * follow the timeline the same way the slides do.
 */
export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Wrapped"
      component={Wrapped}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      durationInFrames={EMPTY_DURATION_FRAMES}
      defaultProps={
        {
          stats: null,
          theme: null,
          boxArtMode: false,
          track: null,
          bpm: DEFAULT_BPM,
          cut: null,
          bars: null,
          lengthMultiplier: null,
        } as WrappedProps
      }
      calculateMetadata={({ props }) => ({
        durationInFrames: planTimeline((props as WrappedProps).stats ?? null, {
          // Same precedence as the component: the track re-times the video.
          bpm: (props as WrappedProps).track?.bpm ?? (props as WrappedProps).bpm ?? DEFAULT_BPM,
          ...((props as WrappedProps).cut ? { cut: (props as WrappedProps).cut! } : {}),
          // Same precedence as the component, for the same reason: a
          // composition whose declared length disagreed with the timeline the
          // component lays out would cut the last slide short.
          ...((props as WrappedProps).bars ? { bars: (props as WrappedProps).bars! } : {}),
          ...((props as WrappedProps).lengthMultiplier
            ? { lengthMultiplier: (props as WrappedProps).lengthMultiplier! }
            : {}),
          ...((props as WrappedProps).textBefore ? { textBefore: (props as WrappedProps).textBefore! } : {}),
        }).durationInFrames,
      })}
    />

    {/*
      The shareable square, rendered beside the MP4. A `Still` rather than a
      one-frame composition, so it never acquires a duration or an audio track.
    */}
    <Still
      id="Square"
      component={Square}
      width={SQUARE.width}
      height={SQUARE.height}
      defaultProps={{ stats: null, theme: null, boxArtMode: false } as SquareProps}
    />
  </>
);
