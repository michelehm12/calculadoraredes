

    (function() {
        // --- FUNCIONES AUXILIARES IP ---
        function ipToLong(ip) {
            return ip.split('.').reduce((acc, oct) => (acc << 8) + parseInt(oct, 10), 0) >>> 0;
        }
        function longToIp(ipLong) {
            return [(ipLong >>> 24) & 255, (ipLong >>> 16) & 255, (ipLong >>> 8) & 255, ipLong & 255].join('.');
        }
        function cidrToMask(prefix) {
            let mask = 0xffffffff << (32 - prefix) >>> 0;
            return longToIp(mask);
        }
        function maskToCidr(mask) {
            let long = ipToLong(mask);
            let cidr = 0;
            while (long & 0x80000000) { cidr++; long <<= 1; }
            return cidr;
        }
        // Calculo wildcard
        function wildcardFromMask(mask) {
            let mLong = ipToLong(mask);
            return longToIp(~mLong >>> 0);
        }

        // --- CALCULADORA IP BÁSICA ---
        document.getElementById('calcIpBtn').addEventListener('click', function() {
            let input = document.getElementById('ipAddress').value.trim();
            let optMask = document.getElementById('optionalMask').value.trim();
            let ip = '', prefix = 24; // default
            if (input.includes('/')) {
                let parts = input.split('/');
                ip = parts[0];
                prefix = parseInt(parts[1], 10);
                if (isNaN(prefix) || prefix < 1 || prefix > 32) prefix = 24;
            } else {
                ip = input;
                // si no tiene /, intentamos con máscara opcional
                if (optMask !== '') {
                    if (optMask.includes('.')) {
                        prefix = maskToCidr(optMask);
                    } else if (optMask.startsWith('/')) {
                        prefix = parseInt(optMask.substring(1), 10);
                    } else {
                        prefix = parseInt(optMask, 10);
                    }
                    if (isNaN(prefix) || prefix < 1 || prefix > 32) prefix = 24;
                } else {
                    // si no hay nada, autodetect clase (sencillo)
                    let first = parseInt(ip.split('.')[0], 10);
                    if (first >= 1 && first <= 126) prefix = 8;
                    else if (first >= 128 && first <= 191) prefix = 16;
                    else if (first >= 192 && first <= 223) prefix = 24;
                    else prefix = 24;
                }
            }
            // validar ip
            let ipLong;
            try {
                ipLong = ipToLong(ip);
            } catch (e) {
                alert('IP inválida');
                return;
            }
            let maskLong = 0xffffffff << (32 - prefix) >>> 0;
            let networkLong = ipLong & maskLong;
            let broadcastLong = networkLong | (~maskLong >>> 0);
            let firstHost = networkLong + 1;
            let lastHost = broadcastLong - 1;
            let hosts = Math.pow(2, 32 - prefix) - 2;

            let maskIp = longToIp(maskLong);
            let wildcard = longToIp(~maskLong >>> 0);
            // Binario
            let binMask = maskIp.split('.').map(oct => parseInt(oct).toString(2).padStart(8, '0')).join('.');
            // Actualizar DOM
            let resDiv = document.getElementById('ipResult');
            resDiv.innerHTML = `
                <div style="display: flex; justify-content: space-between; flex-wrap: wrap;">
                    <span><strong>Address:</strong> ${ip}</span>
                    <span><strong>Netmask:</strong> ${maskIp} = ${prefix}</span>
                </div>
                <div class="wildcard">Wildcard: ${wildcard} &nbsp; ${binMask}</div>
                <hr>
                <div class="info-grid">
                    <div class="info-item"><strong>Network</strong> <span>${longToIp(networkLong)}/${prefix}</span></div>
                    <div class="info-item"><strong>HostMin</strong> <span>${hosts > 0 ? longToIp(firstHost) : 'N/A'}</span></div>
                    <div class="info-item"><strong>HostMax</strong> <span>${hosts > 0 ? longToIp(lastHost) : 'N/A'}</span></div>
                    <div class="info-item"><strong>Broadcast</strong> <span>${longToIp(broadcastLong)}</span></div>
                    <div class="info-item"><strong>Hosts/Net</strong> <span>${Math.max(0, hosts)}</span></div>
                </div>
                <div class="note">🏷️ ${firstOctetClass(ip)}</div>
            `;
        });

        function firstOctetClass(ip) {
            let first = parseInt(ip.split('.')[0], 10);
            if (first >= 1 && first <= 126) return 'Class A, Public/Private depends';
            if (first === 127) return 'Class A, Loopback';
            if (first >= 128 && first <= 191) return 'Class B';
            if (first >= 192 && first <= 223) return 'Class C';
            if (first >= 224 && first <= 239) return 'Class D (Multicast)';
            return 'Class E (Reserved)';
        }

        // --- FLSM (sencilla) ---
        document.getElementById('calcFlsmBtn').addEventListener('click', function() {
            let ip = document.getElementById('flsmIp').value.trim();
            let prefix = parseInt(document.getElementById('flsmPrefix').value, 10);
            let numSubnets = parseInt(document.getElementById('flsmSubnets').value, 10);
            if (isNaN(prefix) || prefix < 1 || prefix > 32 || isNaN(numSubnets) || numSubnets < 1) {
                alert('Parámetros inválidos');
                return;
            }
            // bits extra para subredes
            let bitsNeeded = Math.ceil(Math.log2(numSubnets));
            let newPrefix = prefix + bitsNeeded;
            if (newPrefix > 32) {
                alert('No caben tantas subredes. Demasiados bits requeridos.');
                return;
            }
            let step = Math.pow(2, 32 - newPrefix); // tamaño de cada subred en direcciones
            let baseIpLong = ipToLong(ip) & (0xffffffff << (32 - prefix) >>> 0); // network base
            
            let subnets = [];
            for (let i = 0; i < numSubnets; i++) {
                let subnetLong = baseIpLong + (i * step);
                let broadcast = subnetLong + step - 1;
                let first = subnetLong + 1;
                let last = broadcast - 1;
                let hosts = Math.max(0, step - 2);
                subnets.push({
                    subnet: longToIp(subnetLong) + '/' + newPrefix,
                    range: (hosts > 0) ? `${longToIp(first)} - ${longToIp(last)}` : 'Solo red/broadcast',
                    broadcast: longToIp(broadcast),
                    hosts: hosts
                });
            }
            // Dibujar tabla
            let html = `<table><thead><tr><th>Subred</th><th>Rango usable</th><th>Broadcast</th><th>Hosts</th></tr></thead><tbody>`;
            subnets.forEach(s => {
                html += `<tr><td>${s.subnet}</td><td>${s.range}</td><td>${s.broadcast}</td><td>${s.hosts}</td></tr>`;
            });
            html += `</tbody></table>`;
            document.getElementById('flsmResult').innerHTML = html;
        });

        // --- VLSM: ordenar hosts de mayor a menor ---
        document.getElementById('calcVlsmBtn').addEventListener('click', function() {
            let netInput = document.getElementById('vlsmNetwork').value.trim();
            let hostsInput = document.getElementById('vlsmHosts').value.trim();
            if (!netInput.includes('/')) { alert('Formato red base: ej. 192.168.0.0/24'); return; }
            let [baseIp, basePrefix] = netInput.split('/');
            basePrefix = parseInt(basePrefix, 10);
            if (isNaN(basePrefix) || basePrefix < 1 || basePrefix > 32) return;
            let requiredHosts = hostsInput.split(',').map(h => parseInt(h.trim(), 10)).filter(h => !isNaN(h) && h > 0);
            if (requiredHosts.length === 0) return;
            // Ordenar descendente
            requiredHosts.sort((a,b) => b - a);
            
            let currentIpLong = ipToLong(baseIp) & (0xffffffff << (32 - basePrefix) >>> 0);
            let results = [];
            for (let hosts of requiredHosts) {
                let neededSize = hosts + 2; // red + broadcast + hosts
                let block = 2;
                let bitsHost = 1;
                while (block < neededSize) {
                    block *= 2;
                    bitsHost++;
                }
                let newPrefix = 32 - bitsHost;
                if (newPrefix < basePrefix) { alert('No hay espacio para requerimientos'); break; }
                let subnetLong = currentIpLong;
                let broadcastLong = subnetLong + block - 1;
                let firstHost = subnetLong + 1;
                let lastHost = broadcastLong - 1;
                results.push({
                    subnet: longToIp(subnetLong) + '/' + newPrefix,
                    cidr: '/' + newPrefix,
                    range: `${longToIp(firstHost)} - ${longToIp(lastHost)}`,
                    broadcast: longToIp(broadcastLong),
                    hosts: block - 2,
                });
                currentIpLong = broadcastLong + 1; // siguiente subred
            }
            let tbody = document.querySelector('#vlsmTable tbody');
            tbody.innerHTML = '';
            results.forEach(r => {
                let tr = document.createElement('tr');
                tr.innerHTML = `<td>${r.subnet}</td><td>${r.cidr}</td><td>${r.range}</td><td>${r.broadcast}</td><td>${r.hosts}</td>`;
                tbody.appendChild(tr);
            });
        });

        // Inicializar con un cálculo por defecto
        document.getElementById('calcIpBtn').click();
        document.getElementById('calcFlsmBtn').click();
        document.getElementById('calcVlsmBtn').click();
    })();
