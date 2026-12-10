const form = document.querySelector('#quiz-form');
const result = document.querySelector('#result');
const questions = Array.from(form.querySelectorAll('.question'), field => {
  const feedback = field.querySelector('.feedback');
  return { field, feedback, verdict: feedback.querySelector('strong') };
});

function clearFeedback({ field, feedback }) {
  delete field.dataset.state;
  feedback.hidden = true;
}

form.addEventListener('change', event => {
  const question = questions.find(({ field }) => field.contains(event.target));
  clearFeedback(question);
  result.textContent = '';
});

form.addEventListener('submit', event => {
  event.preventDefault();
  let score = 0;
  for (const { field, feedback, verdict } of questions) {
    const correct = field.querySelector(':checked').value === field.dataset.answer;
    if (correct) score++;
    field.dataset.state = correct ? 'correct' : 'incorrect';
    verdict.textContent = correct ? 'Correct!' : 'Not quite.';
    feedback.hidden = false;
  }
  result.textContent = `${score} / ${questions.length} correct`;
});

form.addEventListener('reset', () => {
  questions.forEach(clearFeedback);
  result.textContent = '';
});

form.hidden = false;
