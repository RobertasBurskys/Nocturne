# Offline control ranker

Load **agent-model.js** as a normal browser script. This is the only model file needed at runtime. All five classifiers run locally using JavaScript. They read descriptions of visible controls supplied by the host app. They have no browser permissions, make no network requests and cannot click anything on their own.

## Contract

The host calls **window.LocalAgent.rank(action, candidates, request)**. The five actions are **search** (text input), **submit**, **result** (matching title), **play** and **fullscreen**. Each candidate can include text, aria, title, placeholder, role, tag, type, href and context strings. Supply disabled and hidden as booleans where applicable. The request includes a title and an optional four-digit year.

The output is a descending array of objects containing the original candidate index and a score from 0 to 1. The host should abstain on an empty response or when the top score is below **LocalAgent.threshold** (0.72). Scores are ranking signals and should not be interpreted as calibrated probabilities. Reject ambiguous controls and verify that the expected screen or playback change actually occurred.

Keep the host's origin and action restrictions independent of the classifier. Feed it visible controls from a trusted source. Never let a prediction grant permissions, submit credentials, buy content, download files or open an unapproved destination. A misleading label can still produce a high score. The classifier does not check media rights, search the web, understand screenshots or resolve arbitrary websites.

## Reproduce

From this directory, use Node.js 18 or newer with no package installation. Run the following commands in order.

    node train.cjs
    node test.cjs

The training script generates 9,685 synthetic, labelled English control examples with a seeded generator. Each of five binary logistic classifiers learns 39 weights using stochastic gradient descent. The shared feature encoder in **runtime.cjs** derives text, title, year, role and field features. Training embeds its output weights and the runtime together in **agent-model.js**. Inference also rejects some clearly inappropriate controls before scoring.

## Regression results

The handwritten test fixtures include *1408* and other requested titles outside the generated training title list. These tests exercise the full ranker, including the explicit exclusions.

| Fixture | Result |
| --- | --- |
| Correct top candidate above the threshold | 43 of 43 |
| Decoy and action pairs below the threshold | 250 of 250 |
| Additional title disambiguation checks | 3 of 3 |

These figures describe a small synthetic test suite. They cannot predict the success rate on real services or devices. A narrow set of English conventions was used to design both the training templates and the tests. Missing labels, unfamiliar terms, dynamic interfaces, non-English labels and names containing terms like “trailer” can cause failures.
