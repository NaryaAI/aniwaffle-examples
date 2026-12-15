export const command = {
  name: 'say',
  description: 'Hear a line in an Aniwaffle voice',
  description_localizations: { ja: 'セリフをAniwaffleの声で聞く' },
  options: [
    {
      type: 3,
      name: 'line',
      description: 'The line. Tags work: <happy>…</happy>, <whispering>…</whispering>, [laughing]',
      description_localizations: { ja: 'セリフ。タグも使えます：<happy>…</happy>、<whispering>…</whispering>、[laughing]' },
      required: true,
      max_length: 400,
    },
    { type: 3, name: 'voice', description: 'Voice', description_localizations: { ja: '声' }, autocomplete: true },
    {
      type: 3,
      name: 'model',
      description: 'Mono (default), Flash (fastest) or Stereo (headphones)',
      description_localizations: { ja: 'Mono（標準）、Flash（最速）、Stereo（ヘッドホン向け）' },
      choices: [
        { name: 'Mono', value: 'mono' },
        { name: 'Flash', value: 'flash' },
        { name: 'Stereo', value: 'stereo' },
      ],
    },
  ],
}
