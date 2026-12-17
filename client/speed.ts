const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

// Keep the menu inside the fullscreen player and its shadow root.
export function mountSpeedMenu(
  group: HTMLElement,
  label: string,
  normal: string,
  change: (rate: number) => void,
) {
  const trigger = group.querySelector("button")!;
  const menu = group.querySelector<HTMLElement>('[role="menu"]')!;
  const doc = group.ownerDocument;
  trigger.title = label;
  let selected = rates.indexOf(1);

  const options = rates.map((rate, index) => {
    const item = doc.createElement("button");
    item.type = "button";
    item.tabIndex = -1;
    item.setAttribute("role", "menuitemradio");
    item.textContent = rate + "×";
    if (rate === 1) {
      item.className = "normal";
      item.append(" " + normal);
    }
    item.onclick = () => {
      change(rate);
      selected = index;
      update();
      close(true);
    };
    menu.append(item);
    return item;
  });

  function update() {
    trigger.textContent = rates[selected] + "×";
    trigger.setAttribute("aria-label", label + " " + trigger.textContent);
    options.forEach((item, i) => item.setAttribute("aria-checked", String(i === selected)));
  }

  function outside(event: Event) {
    if (!event.composedPath().includes(group)) close();
  }

  function focusOption(index: number) {
    const item = options[index];
    item.focus({ preventScroll: true });
    if (menu.scrollHeight > menu.clientHeight) item.scrollIntoView({ block: "nearest" });
  }

  function open() {
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside, true);
    focusOption(selected);
  }

  function close(restoreFocus = false) {
    if (menu.hidden) return;
    doc.removeEventListener("pointerdown", outside, true);
    doc.removeEventListener("focusin", outside, true);
    trigger.setAttribute("aria-expanded", "false");
    menu.hidden = true;
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  trigger.onclick = () => (menu.hidden ? open() : close(true));
  group.onkeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    if (menu.hidden) {
      if (key !== "ArrowDown" && key !== "ArrowUp") return;
      open();
    } else if (key === "Escape") {
      close(true);
    } else if (key === "Tab") {
      close(true);
      return;
    } else {
      // Focus can move without changing the rate. Buttons handle Enter/Space.
      event.stopPropagation();
      const current = options.indexOf(event.target as HTMLButtonElement);
      let next = current;
      if (key === "Home") next = 0;
      else if (key === "End") next = options.length - 1;
      else if (key === "ArrowRight" || key === "ArrowDown") next++;
      else if (key === "ArrowLeft" || key === "ArrowUp") next--;
      else return;
      focusOption((next + options.length) % options.length);
    }
    event.preventDefault();
    event.stopPropagation();
  };
  update();
  return {
    close,
    get expanded() {
      return !menu.hidden;
    },
  };
}
