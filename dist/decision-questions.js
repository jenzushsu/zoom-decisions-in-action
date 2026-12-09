import { objects } from './demo-data.js';

const choice = (name, instructions, options) => ({
  type: 'choice', name, instructions,
  choices: Object.entries(options).map(([value, description]) => ({ value, description }))
});

export const decisionQuestions = {
  route: [choice('inbox', 'Which team should handle this incoming message?', {
    Sales: 'Purchasing, quotes, product plans, and upgrades.',
    Support: 'Technical issues and product assistance.',
    Billing: 'Charges, payments, invoices, and refunds.'
  })],
  see: [choice('condition', 'Use the image when present. Choose No identifiable fruit if no fruit is visible or recognizable, even if the description mentions fruit. If fruit is visible, use the image and description to assess its condition. For text alone, choose No identifiable fruit when the description does not identify a fruit.', {
    Fresh: 'Sound and firm, with no visible signs of spoilage or advanced ripeness.',
    Ripe: 'At eating ripeness and sound, with typical fruit-specific color or light speckling.',
    Spoiled: 'Mold, rot, or obvious decay.',
    'No identifiable fruit': 'No recognizable fruit in the image, or no identifiable fruit in text-only input.'
  })],
  react: [choice('expression', [
    'Choose the expression that best fits the message as a whole. Consider the situation, implied meaning, and tone, including sarcasm, negation, figurative language, and mixed emotions.',
    'If the wording and situation point to different emotions, respond to what the message conveys in context. Prioritize Concerned when the situation calls for empathy. Use Listening when the tone is unclear and there is no clear need for concern.'
  ].join(' '), {
    Happy: 'Sincere joy, gratitude, excitement, or good news in context.',
    Concerned: 'An empathetic response to distress or a serious adverse event.',
    Surprised: 'An appropriate response to something unexpected.',
    Listening: 'A neutral, mixed, or uncertain message with no clear need for concern.'
  })],
  act: objects.map((object, index) => choice(
    `object_${object.id}`,
    `Choose the bin for object ${index + 1} from the left, a ${object.color} ${object.shape}. Follow the supplied sorting instruction. When grouping by color, use A for blue, B for purple, C for orange. When grouping by shape, use A for circles, B for squares, C for triangles. Use bin C for unmatched objects unless the instruction specifies another fallback.`,
    { A: 'Bin A.', B: 'Bin B.', C: 'Bin C.' }
  ))
};

export function buildDecisionPayload({ demo, text, image }) {
  const questions = decisionQuestions[demo];
  if (!image) return { input: text, questions };
  const content = [];
  if (text) content.push({ type: 'input_text', text });
  content.push({ type: 'input_image', image_url: image });
  return { input: [{ role: 'user', content }], questions, enable_image_input: true };
}
