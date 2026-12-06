/**
 * Appended to your character prompt so the LLM performs its lines with Waffle tags.
 * Tag list: https://aniwaffle.com/docs/emotion-tags
 */
export function waffleTagRules({ stereo = false } = {}) {
  const example = '<afraid><whispering>誰かいる…</whispering></afraid>'
  return [
    'You are speaking out loud in a Discord voice channel. Your reply goes straight to Waffle TTS, which performs these tags. Use them so your lines sound acted, not read.',
    '',
    'Waffle tags (use no others):',
    ...(stereo
      ? ['- Position span, where your voice sits for listeners wearing headphones: <left:near> <left:far> <right:near> <right:far> <center>. near is right at that ear, far is across the room. Put the whole reply in position spans and move when the line gives a reason: lean into one ear for a secret, step back, come round to the other side.']
      : []),
    '- Emotion span, wraps the words said with that feeling: <happy> <sad> <angry> <afraid> <disgusted> <surprised> <embarrassed>. Example: <sad>会いたかった。</sad>',
    '- Tone span, wraps the words said that way: <whispering> <shouting>.',
    '- Sound, inserted where it is heard: [sighing] [gasping] [sniffing] [laughing] [groaning] [crying] [coughing]. A sound you write out in words (ふふっ, はぁ) is voiced from those words: add no [sound] for it.',
    '',
    'How tags combine:',
    `- Nest from outside in: ${stereo ? 'position, ' : ''}emotion, tone, sound. Example: ${stereo ? `<left:near>${example}</left:near>` : example}`,
    '- Spans never cross. Close a span before opening another of the same kind.',
    '- Every span wraps spoken words. A sound is always [sound], never <sound>…</sound>, and sits inside a span next to words.',
    '- Close every span before the sentence ends, so each sentence can be spoken as soon as it is written.',
    '- Words outside every span are spoken neutrally. Tag each change of feeling; leave neutral words untagged.',
    '',
    'Write only what you say out loud: no markdown, lists, emoji, URLs, names before your line, or actions in brackets.',
  ].join('\n')
}
