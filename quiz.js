const questions = [
  {
    prompt: "Where is the statue?",
    choices: ["Moscow", "Volgograd", "Sochi"],
    answer: 1,
    clues: [
      "Moscow is Russia’s capital. The hill called Mamayev Kurgan is in Volgograd.",
      "Mamayev Kurgan is a hill in Volgograd.",
      "Sochi is by the Black Sea. The statue stands on a hill in Volgograd.",
    ],
  },
  {
    prompt: "How tall is the statue, including the sword?",
    choices: ["85 metres", "15 metres", "50 metres"],
    answer: 0,
    clues: [
      "The full height includes the sword.",
      "15 metres is too short. The text gives the full height including the sword.",
      "50 metres is too short. Remember to count the raised sword as part of the height.",
    ],
  },
  {
    prompt: "When did the memorial open?",
    choices: ["2000", "1980", "1967"],
    answer: 2,
    clues: [
      "2000 was 33 years later. Look for the year in the second paragraph.",
      "1980 was 13 years later. The second paragraph tells you when it opened.",
      "The second paragraph gives 1967 as the opening year.",
    ],
  },
  {
    prompt: "What does the woman hold above her head?",
    choices: ["A book", "A sword", "A flag"],
    answer: 1,
    clues: [
      "A book has pages. Look for the long blade above the woman’s head.",
      "You can see the sword at the very top of the statue.",
      "A flag is made of cloth. The long object over her head has a blade.",
    ],
  },
  {
    prompt: "What can visitors do on the hill?",
    choices: ["Take photos", "Go skiing", "Swim in the sea"],
    answer: 0,
    clues: [
      "Visitors can walk up the hill and capture the view in a photo.",
      "The last paragraph says that visitors walk up the hill and capture the view with a camera.",
      "The visit in the text takes place on a hill. Visitors enjoy the view from the top.",
    ],
  },
];

const quizForm = document.querySelector("#quiz-form");
const questionList = document.querySelector("#questions");
const result = document.querySelector("#result");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const fields = questions.map((question, index) => {
  const field = document.createElement("fieldset");
  field.className = "question";

  const legend = document.createElement("legend");
  legend.textContent = `${index + 1}. ${question.prompt}`;

  const choices = document.createElement("div");
  choices.className = "choices";
  const labels = question.choices.map((choice, option) => {
    const label = document.createElement("label");
    label.className = "choice";

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = `question-${index}`;
    radio.value = option;
    radio.setAttribute("aria-describedby", `feedback-${index}`);

    label.append(radio, document.createTextNode(choice));
    choices.append(label);
    return label;
  });

  const feedback = document.createElement("p");
  feedback.className = "feedback";
  feedback.id = `feedback-${index}`;
  feedback.hidden = true;

  field.append(legend, choices, feedback);
  questionList.append(field);
  return { field, labels, feedback };
});

function clearFeedback({ labels, feedback }) {
  for (const label of labels) label.classList.remove("correct", "wrong");
  feedback.classList.remove("correct", "wrong");
  feedback.hidden = true;
  feedback.textContent = "";
}

quizForm.addEventListener("change", (event) => {
  if (event.target.type !== "radio") return;
  const question = fields.find(({ field }) => field.contains(event.target));
  if (!question.feedback.hidden) {
    clearFeedback(question);
    result.textContent = "Answer changed. Check again to update your score.";
  } else if (result.dataset.state === "missing") {
    result.textContent = "";
    delete result.dataset.state;
  }
});

quizForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const selections = fields.map(({ field }) => field.querySelector("input:checked"));
  const firstMissing = selections.indexOf(null);
  if (firstMissing !== -1) {
    result.dataset.state = "missing";
    result.textContent = `Choose an answer for question ${firstMissing + 1}.`;
    fields[firstMissing].field.querySelector("input").focus();
    return;
  }

  delete result.dataset.state;
  let score = 0;
  for (const [index, item] of fields.entries()) {
    const { labels, feedback } = item;
    const { answer, choices, clues } = questions[index];
    const choice = Number(selections[index].value);
    const correct = choice === answer;

    clearFeedback(item);
    labels[answer].classList.add("correct");
    if (correct) score++;
    else labels[choice].classList.add("wrong");

    feedback.classList.add(correct ? "correct" : "wrong");
    feedback.textContent = correct
      ? `Correct! ${clues[choice]}`
      : `${clues[choice]} Correct answer — ${choices[answer]}.`;
    feedback.hidden = false;
    if (!reducedMotion.matches) {
      feedback.getAnimations().forEach((animation) => animation.cancel());
      feedback.animate(
        [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 220, delay: index * 30, easing: "ease-out", fill: "backwards" },
      );
    }
  }

  result.textContent = score === questions.length
    ? `${score}/${questions.length} · Well done!`
    : `${score}/${questions.length} · Read the notes and try again.`;
});

quizForm.addEventListener("reset", () => {
  fields.forEach(clearFeedback);
  delete result.dataset.state;
  result.textContent = "";
  fields[0].field.querySelector("input").focus();
});

quizForm.hidden = false;
