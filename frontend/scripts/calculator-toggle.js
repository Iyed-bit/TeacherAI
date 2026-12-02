document.addEventListener("DOMContentLoaded", () => {
  const calculator = document.getElementById("cal");
  if (!calculator) {
    return;
  }

  document.querySelectorAll(".calculator-button").forEach((button) => {
    button.addEventListener("click", () => {
      const isOpen = calculator.classList.toggle("transform-visible");
      calculator.inert = !isOpen;
      calculator.setAttribute("aria-hidden", String(!isOpen));
      button.setAttribute("aria-expanded", String(isOpen));
    });
  });
});
