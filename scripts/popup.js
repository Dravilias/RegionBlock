async function getCountries() {
    const response = await fetch('https://restcountries.com/v3.1/all?fields=name,flag');
    const data = await response.json();
    return data;
}

function renderList(blocklist) {
    const list = document.getElementById('list');
    list.innerHTML = '';

    blocklist.forEach(function(term, index) {
        const li = document.createElement('li');

        const span = document.createElement('span');
        span.textContent = term;

        const btn = document.createElement('button');
        btn.textContent = '×';
        btn.className = 'remove';
        btn.addEventListener('click', function() {
            blocklist.splice(index, 1);
            chrome.storage.sync.set({ blocklist });
            renderList(blocklist);
        });

        li.appendChild(span);
        li.appendChild(btn);
        list.appendChild(li);
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    const countries = await getCountries();
    const select = document.getElementById('country-select');

    countries.sort((a, b) => a.name.common.localeCompare(b.name.common));

    countries.forEach(country => {
        const option = document.createElement("option");
        option.value = country.name.common;
        option.textContent = `${country.flag} ${country.name.common}`;
        select.appendChild(option);
    });

    const addButton = document.getElementById('add');

    chrome.storage.sync.get(['blocklist'], function(result) {
        let blocklist = result.blocklist || [];
        renderList(blocklist);

        addButton.addEventListener('click', function() {
            const country = select.value;
            if (!country || blocklist.includes(country)) return;
            blocklist.push(country);
            chrome.storage.sync.set({ blocklist });
            renderList(blocklist);
        });
    });
});