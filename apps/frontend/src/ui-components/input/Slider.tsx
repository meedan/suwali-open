import clsx from 'clsx';
import { Slider as SliderPrimitive } from 'radix-ui';
import React from 'react';

import styles from './Slider.module.css';

type SliderProps = Omit<React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>, 'aria-label'> & {
  // The thumb is what takes focus, so it carries the name and the readable value
  label: string;
  valueText?: string;
  trackClassName?: string;
  thumbClassName?: string;
  // Drawn in the track in place of the filled range, or false for none
  range?: React.ReactNode;
};

const Slider = React.forwardRef<React.ElementRef<typeof SliderPrimitive.Root>, SliderProps>(({
  className,
  label,
  valueText,
  trackClassName,
  thumbClassName,
  range,
  ...props
}, forwardedRef) => (
  <SliderPrimitive.Root ref={forwardedRef} className={clsx(styles.slider, className)} {...props}>
    <SliderPrimitive.Track className={clsx(styles.track, trackClassName)}>
      {range ?? <SliderPrimitive.Range className={styles.range} />}
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb aria-label={label} aria-valuetext={valueText} className={clsx(styles.thumb, thumbClassName)} />
  </SliderPrimitive.Root>
));

Slider.displayName = 'Slider';

export default Slider;
