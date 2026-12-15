import { LESSONS } from '../../shared/lessons';
import styles from './LearningPanel.module.css';

export default function LearningPanel() {
  return (
    <section className={styles.panel} aria-label="Learning center">
      <h2 className={styles.title}>Learning center</h2>
      <p className={styles.note}>Short local lessons behind the numbers in your dashboard.</p>
      {LESSONS.map((lesson) => (
        <details key={lesson.id} className={styles.lesson}>
          <summary className={styles.summary}>
            <span>{lesson.title}</span>
            <span className={styles.minutes}>{lesson.minutes} min</span>
          </summary>
          {lesson.body.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className={styles.paragraph}>
              {paragraph}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
