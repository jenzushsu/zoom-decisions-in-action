import { buildDecisionPayload, decisionQuestions } from './decision-questions.js';

const fields = document.querySelector('#request-fields');
const questions = document.querySelector('#request-questions');
const exchange = document.querySelector('#inspection');
const note = document.querySelector('#inspection-note');
const requestBody = document.querySelector('#request');
const responseBody = document.querySelector('#response');

function node(tag, content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}

function field(name, description) {
  const row = node('div');
  const label = node('dt');
  label.append(node('code', name));
  row.append(label, node('dd', description));
  return row;
}

function questionCard(question, index) {
  const card = node('details');
  card.className = 'request-question';
  card.open = index === 0;
  const summary = node('summary');
  const type = node('span', question.type);
  type.className = 'question-type';
  summary.append(node('code', question.name), type);
  card.append(summary, node('h4', 'Instructions'), node('p', question.instructions));

  const options = question.choices ?? question.levels;
  if (options?.length) {
    card.append(node('h4', question.choices ? 'Choices' : 'Levels'));
    const list = node('dl');
    for (const [optionIndex, option] of options.entries()) {
      list.append(field(option.value ?? `${optionIndex} · ${option.label}`, option.description ?? ''));
    }
    card.append(list);
  }
  return card;
}

export function showRequestDefinition(demo) {
  const input = {
    route: 'String · the incoming message.',
    see: 'String for a description, or an array of user messages with image and optional text parts.',
    react: 'String · your typed message or speech transcript.',
    act: 'Array of user messages with the sorting instruction and a conveyor image.'
  };
  const imageField = {
    see: 'Boolean · true when a photo is included.',
    act: 'Boolean · true for the conveyor image.'
  };
  const rows = [field('input', input[demo]), field('questions', 'Array · the question objects below.')];
  if (imageField[demo]) rows.push(field('enable_image_input', imageField[demo]));
  rows.push(field('model', 'String · omitted to use Zoom’s default, zoom-decisions (Standard).'));
  fields.replaceChildren(...rows);
  questions.replaceChildren(...decisionQuestions[demo].map(questionCard));
  exchange.hidden = true;
  requestBody.textContent = '';
  responseBody.textContent = '';
  note.textContent = 'Run this demo to see its request body and decision.';
}

export function showInspection(input, result) {
  const { image } = input;
  const imageSummary = image ? `[${image.slice(5, image.indexOf(';'))}, ${image.length} data URL characters]` : undefined;
  const payload = buildDecisionPayload({ ...input, image: imageSummary });
  requestBody.textContent = JSON.stringify(payload, null, 2);
  responseBody.textContent = JSON.stringify(result, null, 2);
  note.textContent = image ? 'Image bytes are summarized in the request body.' : '';
  exchange.hidden = false;
}
