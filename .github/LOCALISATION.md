# Portfolio localisation

The Russian homepage is the source for the English and Azerbaijani versions.
Keep the same sections, cards, links, images, video IDs and expansion behaviour.
`index.html` and `index-en.html` are identical English entry points. The `/plus/`
pages are generated from these files during publication.

When Russian copy changes, translate the affected text and accessible labels in
both other languages in context, then run:

```
python .github/scripts/check-localisation-parity.py --update-baseline
python .github/scripts/check-localisation-parity.py
```

The first command records fingerprints of the Russian homepage copy and the
Russian chronicle file only after the page structures and links match. Do not
update them before reviewing the translations and the corresponding chronicle.
The publish workflow runs the second command, so Russian copy or structural drift
stops deployment rather than silently leaving an old language version live.

Preserve the owner's Azerbaijani terminology: use **keçid** for a referral visit,
**partnyor** for a business partner, and spell **milyon** out. Keep names, brands,
dates and quantities intact. Translate whole descriptions in context; do not
assume a machine translation or its reverse translation establishes native-level
quality. The owner's separate translation sheet and the temporary review data
are not automatically applied or modified by this check.

Cards can embed separate applications. Their own language support must be
verified independently; the space-exploration atlas currently supports Russian
and English, while the portfolio itself also supports Azerbaijani.
