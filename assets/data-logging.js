(() => {
  const get = id => document.getElementById(id);
  const form = get('settings');
  const template = get('demo').textContent;
  const buttons = document.querySelectorAll('#logger button');

  function update() {
    const motor = get('motor').value;
    const rows = Number(get('rows').value);
    const expected = Number(get('rate').value) * Number(get('seconds').value);
    const valid = form.checkValidity() && motor.trim().length > 0;
    buttons.forEach(button => {
      if ((button.dataset.file || button.dataset.copy) === 'demo') button.disabled = !valid;
    });
    if (!valid) {
      get('estimate').textContent = 'Enter a motor name and whole numbers within the field limits.';
      get('demo').textContent = get('allocation').textContent = 'Check the settings above.';
      return;
    }
    const margin = rows > expected ? 'Room for ' + (rows - expected) + ' extra samples.'
      : 'Increase the buffer above ' + expected + ' rows to leave a margin.';
    get('estimate').textContent = expected + ' expected samples · ' +
      (rows * 28 / 1000).toFixed(2) + ' KB of raw arrays. ' + margin;
    get('allocation').textContent = 'RAMDataLogger log = new RAMDataLogger(' + rows + ');';
    get('demo').textContent = template
      .replace('RAMDataLogger(10000)', 'RAMDataLogger(' + rows + ')')
      .replace('getRuntime() < 10.0', 'getRuntime() < ' + Number(get('seconds').value) + '.0')
      .replace('"shooter"', () => JSON.stringify(motor));
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', update);
  update();

  buttons.forEach(button => button.addEventListener('click', async () => {
    const source = get(button.dataset.file || button.dataset.copy);
    if (button.dataset.file) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([source.textContent, '\n'], {type: 'text/plain'}));
      link.download = button.getAttribute('download');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      return;
    }
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
    } catch {
      source.parentElement.open = true;
      window.getSelection().selectAllChildren(source);
      button.textContent = 'Copy manually';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2200);
  }));
})();
