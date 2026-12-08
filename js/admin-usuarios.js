let usuarios = [];

document.addEventListener('DOMContentLoaded', async function () {
    const { data: { session } } = await supabaseClient.auth.getSession();

    if (!session) {
        window.location.href = 'login.html';
        return;
    }

    document.getElementById('btn-sair').addEventListener('click', async function () {
        await supabaseClient.auth.signOut();
        window.location.href = 'login.html';
    });

    const { data: perfil, error: erroPerfil } = await supabaseClient
        .from('profiles')
        .select('nome, is_admin')
        .eq('id', session.user.id)
        .single();

    document.getElementById('carregando').style.display = 'none';

    if (erroPerfil || !perfil || !perfil.is_admin) {
        document.getElementById('sem-permissao').style.display = 'block';
        return;
    }

    const nomeEl = document.getElementById('nome-usuario-logado');
    if (nomeEl) nomeEl.textContent = perfil.nome || session.user.email;

    document.getElementById('painel').style.display = 'block';

    await carregarUsuarios();

    document.getElementById('busca-usuario').addEventListener('input', function () {
        renderUsuarios(this.value.trim().toLowerCase());
    });

    document.getElementById('btn-exportar').addEventListener('click', exportarUsuariosCSV);

    iniciarNovoUsuario();
});

// ===== Exporta a lista atual de usuários para um arquivo CSV (abre direto no Excel) =====
function exportarUsuariosCSV() {
    const colunas = ['nome', 'email', 'telefone', 'cargo', 'is_admin', 'created_at'];
    const cabecalho = ['Nome', 'E-mail', 'Telefone', 'Cargo', 'Admin', 'Cadastrado em'];

    function escaparCsv(valor) {
        const texto = String(valor === null || valor === undefined ? '' : valor);
        return '"' + texto.replace(/"/g, '""') + '"';
    }

    const linhas = [cabecalho.map(escaparCsv).join(';')];
    usuarios.forEach(function (u) {
        linhas.push(colunas.map(function (col) { return escaparCsv(u[col]); }).join(';'));
    });

    // BOM no início para o Excel reconhecer acentuação em UTF-8
    const conteudo = '\uFEFF' + linhas.join('\r\n');
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'usuarios-curso-alvorada-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
}

async function carregarUsuarios() {
    const lista = document.getElementById('lista-usuarios');
    lista.innerHTML = '<p style="color: var(--cinza-claro);">Carregando usuários...</p>';

    const { data, error } = await supabaseClient
        .from('profiles')
        .select('id, nome, email, telefone, cargo, is_admin, created_at')
        .order('created_at', { ascending: false });

    if (error) {
        lista.innerHTML = '<p style="color: var(--vermelho-urgencia);">Erro ao carregar usuários: ' + error.message + '</p>';
        return;
    }

    usuarios = data || [];
    renderUsuarios('');
}

function renderUsuarios(filtro) {
    const lista = document.getElementById('lista-usuarios');

    const filtrados = usuarios.filter(function (u) {
        if (!filtro) return true;
        return (u.nome || '').toLowerCase().includes(filtro) || (u.email || '').toLowerCase().includes(filtro);
    });

    if (filtrados.length === 0) {
        lista.innerHTML = '<p style="color: var(--cinza-claro);">Nenhum usuário encontrado.</p>';
        return;
    }

    lista.innerHTML = '';
    filtrados.forEach(function (usuario) {
        const card = document.createElement('div');
        card.className = 'card';
        card.style.display = 'flex';
        card.style.alignItems = 'center';
        card.style.justifyContent = 'space-between';
        card.style.gap = '16px';

        const badgeAdmin = usuario.is_admin
            ? '<span style="font-size: 0.75rem; background: var(--verde-principal); color: white; padding: 2px 8px; border-radius: 50px; margin-left: 8px;">admin</span>'
            : '';

        card.innerHTML =
            '<div style="flex: 1;">' +
                '<strong style="color: var(--verde-escuro);">' + (usuario.nome || '(sem nome)') + '</strong>' + badgeAdmin + '<br>' +
                '<span style="font-size: 0.85rem; color: var(--cinza-claro);">' + usuario.email + ' · ' + (usuario.telefone || '-') + (usuario.cargo ? ' · ' + usuario.cargo : '') + '</span>' +
            '</div>';

        const acoes = document.createElement('div');
        acoes.style.cssText = 'display: flex; gap: 8px; flex-shrink: 0;';

        const btnEditar = document.createElement('button');
        btnEditar.type = 'button';
        btnEditar.textContent = 'Editar';
        btnEditar.style.cssText = 'padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; border: 1px solid var(--verde-principal); color: var(--verde-principal); background: white;';
        btnEditar.addEventListener('click', function () {
            abrirEdicao(card, usuario);
        });

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = usuario.is_admin ? 'Remover admin' : 'Tornar admin';
        btn.style.cssText = 'padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; border: none; color: white; flex-shrink: 0; background: ' +
            (usuario.is_admin ? 'var(--vermelho-urgencia)' : 'var(--verde-principal)') + ';';
        btn.addEventListener('click', async function () {
            const novoValor = !usuario.is_admin;
            if (novoValor && !confirm('Tornar "' + (usuario.nome || usuario.email) + '" administrador da plataforma?')) return;

            btn.disabled = true;
            btn.textContent = 'Salvando...';
            const { error } = await supabaseClient
                .from('profiles')
                .update({ is_admin: novoValor })
                .eq('id', usuario.id);

            if (error) {
                alert('Erro ao atualizar: ' + error.message);
                btn.disabled = false;
                btn.textContent = usuario.is_admin ? 'Remover admin' : 'Tornar admin';
                return;
            }
            await carregarUsuarios();
        });

        acoes.appendChild(btnEditar);
        acoes.appendChild(btn);
        card.appendChild(acoes);
        lista.appendChild(card);
    });
}

// ===== Edição inline de nome/telefone/cargo de um usuário =====
function abrirEdicao(card, usuario) {
    card.innerHTML =
        '<div style="width: 100%;">' +
            '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">' +
                '<input type="text" class="form-input campo-nome" value="' + (usuario.nome || '').replace(/"/g, '&quot;') + '" placeholder="Nome">' +
                '<input type="tel" class="form-input campo-telefone" value="' + (usuario.telefone || '').replace(/"/g, '&quot;') + '" placeholder="Telefone">' +
                '<input type="text" class="form-input campo-cargo" value="' + (usuario.cargo || '').replace(/"/g, '&quot;') + '" placeholder="Cargo" style="grid-column: span 2;">' +
            '</div>' +
            '<p style="font-size: 0.8rem; color: var(--cinza-claro); margin-bottom: 12px;">E-mail (não editável aqui): ' + usuario.email + '</p>' +
            '<div style="display: flex; gap: 8px;">' +
                '<button type="button" class="btn-salvar-edicao" style="background: var(--verde-principal); color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer;">Salvar</button>' +
                '<button type="button" class="btn-cancelar-edicao" style="background: none; border: 1px solid var(--cinza-claro); color: var(--cinza-claro); padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer;">Cancelar</button>' +
            '</div>' +
        '</div>';

    card.querySelector('.btn-cancelar-edicao').addEventListener('click', function () {
        renderUsuarios(document.getElementById('busca-usuario').value.trim().toLowerCase());
    });

    card.querySelector('.btn-salvar-edicao').addEventListener('click', async function () {
        const btnSalvar = this;
        const nome = card.querySelector('.campo-nome').value.trim();
        const telefone = card.querySelector('.campo-telefone').value.trim();
        const cargo = card.querySelector('.campo-cargo').value.trim();

        btnSalvar.disabled = true;
        btnSalvar.textContent = 'Salvando...';

        const { error } = await supabaseClient
            .from('profiles')
            .update({ nome: nome, telefone: telefone, cargo: cargo })
            .eq('id', usuario.id);

        if (error) {
            alert('Erro ao salvar: ' + error.message);
            btnSalvar.disabled = false;
            btnSalvar.textContent = 'Salvar';
            return;
        }
        await carregarUsuarios();
    });
}

// ===== Criar usuário pelo painel, já com os cursos liberados =====
function escaparHtml(valor) {
    return String(valor === null || valor === undefined ? '' : valor)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Cliente separado, sem guardar sessão: o signUp do novo usuário não derruba o login do admin
function criarClienteCadastro() {
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: 'sb-admin-novo-usuario'
        }
    });
}

function gerarSenhaAleatoria() {
    const caracteres = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const valores = new Uint32Array(10);
    crypto.getRandomValues(valores);
    return Array.from(valores, function (v) { return caracteres[v % caracteres.length]; }).join('');
}

let cursosNovoUsuario = [];
let ultimoAcessoCriado = '';

function iniciarNovoUsuario() {
    const box = document.getElementById('box-novo-usuario');
    document.getElementById('btn-toggle-novo-usuario').addEventListener('click', function () {
        const abrindo = box.style.display === 'none';
        box.style.display = abrindo ? 'block' : 'none';
        if (abrindo) carregarCursosNovoUsuario();
    });

    document.getElementById('btn-gerar-senha').addEventListener('click', function () {
        document.getElementById('novo-senha').value = gerarSenhaAleatoria();
    });

    document.getElementById('btn-criar-usuario').addEventListener('click', criarUsuario);

    document.getElementById('btn-copiar-acesso').addEventListener('click', function () {
        const btn = this;
        navigator.clipboard.writeText(ultimoAcessoCriado).then(function () {
            btn.textContent = '✅ Copiado!';
            setTimeout(function () { btn.textContent = 'Copiar dados de acesso'; }, 2000);
        });
    });
}

async function carregarCursosNovoUsuario() {
    const container = document.getElementById('novo-cursos');
    const { data, error } = await supabaseClient
        .from('cursos')
        .select('*')
        .order('nome', { ascending: true });

    if (error) {
        container.innerHTML = '<span style="color: var(--vermelho-urgencia); font-size: 0.85rem;">Erro ao carregar cursos: ' + escaparHtml(error.message) + '</span>';
        return;
    }

    cursosNovoUsuario = data || [];
    if (cursosNovoUsuario.length === 0) {
        container.innerHTML = '<span style="color: var(--cinza-claro); font-size: 0.85rem;">Nenhum curso cadastrado ainda.</span>';
        return;
    }

    container.innerHTML = cursosNovoUsuario.map(function (curso) {
        return '<label style="display: flex; align-items: center; gap: 8px; font-size: 0.9rem; cursor: pointer;">' +
            '<input type="checkbox" class="novo-curso-check" value="' + curso.id + '"> ' + escaparHtml(curso.nome) +
            (curso.ativo === false ? ' <span style="font-size: 0.75rem; color: var(--cinza-claro);">(inativo)</span>' : '') +
            '</label>';
    }).join('');
}

function mostrarMsgNovoUsuario(texto, sucesso) {
    const msg = document.getElementById('novo-msg');
    msg.textContent = texto;
    msg.style.display = 'block';
    msg.style.background = sucesso ? '#e8f5ed' : '#fdecea';
    msg.style.color = sucesso ? '#16a34a' : '#dc3545';
    msg.style.border = '1px solid ' + (sucesso ? '#c3e6cb' : '#f5c6cb');
}

async function buscarPerfilPorEmail(email) {
    const { data } = await supabaseClient
        .from('profiles')
        .select('id, nome')
        .eq('email', email)
        .maybeSingle();
    return data;
}

async function criarUsuario() {
    const btn = document.getElementById('btn-criar-usuario');
    const btnCopiar = document.getElementById('btn-copiar-acesso');
    const nome = document.getElementById('novo-nome').value.trim();
    const email = document.getElementById('novo-email').value.trim().toLowerCase();
    const telefone = document.getElementById('novo-telefone').value.trim();
    const cargo = document.getElementById('novo-cargo').value.trim();
    const senha = document.getElementById('novo-senha').value;
    const cursoIds = Array.from(document.querySelectorAll('.novo-curso-check:checked')).map(function (c) { return Number(c.value); });

    btnCopiar.style.display = 'none';

    if (!nome || !email) {
        mostrarMsgNovoUsuario('Preencha nome e e-mail.', false);
        return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        mostrarMsgNovoUsuario('E-mail inválido.', false);
        return;
    }
    if (!senha || senha.length < 6) {
        mostrarMsgNovoUsuario('A senha precisa ter no mínimo 6 caracteres.', false);
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Criando...';

    try {
        let alunoId = null;
        let jaExistia = false;
        let precisaConfirmarEmail = false;

        const { data, error } = await criarClienteCadastro().auth.signUp({
            email: email,
            password: senha,
            options: { data: { nome: nome, telefone: telefone, cargo: cargo } }
        });

        // Supabase responde "já cadastrado" com erro, ou com um usuário sem identities (quando a confirmação de e-mail está ligada)
        const emailJaUsado = (error && /already|registered|exists/i.test(error.message)) ||
            (!error && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0);

        if (emailJaUsado) {
            const perfil = await buscarPerfilPorEmail(email);
            if (!perfil) throw new Error('Esse e-mail já tem conta, mas não encontrei o perfil dele.');
            alunoId = perfil.id;
            jaExistia = true;
        } else if (error) {
            throw error;
        } else {
            alunoId = data.user && data.user.id;
            precisaConfirmarEmail = !data.session;
        }

        if (!alunoId) throw new Error('Não foi possível obter o ID do usuário criado.');

        if (cursoIds.length > 0) {
            const linhas = cursoIds.map(function (cursoId) {
                return { aluno_id: alunoId, curso_id: cursoId, liberado: true };
            });
            const { error: erroMatricula } = await supabaseClient
                .from('matriculas')
                .upsert(linhas, { onConflict: 'aluno_id,curso_id' });

            if (erroMatricula) {
                throw new Error('Usuário criado, mas falhou ao liberar os cursos: ' + erroMatricula.message +
                    '\nConfira se a política "matriculas_insert_admin" foi criada no Supabase (supabase/schema.sql).');
            }
        }

        const nomesCursos = cursosNovoUsuario
            .filter(function (c) { return cursoIds.indexOf(c.id) !== -1; })
            .map(function (c) { return c.nome; });
        const linkLogin = window.location.origin + '/login.html';

        if (jaExistia) {
            mostrarMsgNovoUsuario('Esse e-mail já tinha conta. A senha dele continua a mesma de antes.' +
                (nomesCursos.length ? '\nAcesso liberado em: ' + nomesCursos.join(', ') : ''), true);
        } else {
            ultimoAcessoCriado = 'Acesso à área do aluno\nLink: ' + linkLogin + '\nE-mail: ' + email + '\nSenha: ' + senha;
            mostrarMsgNovoUsuario('✅ Usuário criado.' +
                (nomesCursos.length ? '\nAcesso liberado em: ' + nomesCursos.join(', ') : '\nNenhum curso liberado.') +
                (precisaConfirmarEmail ? '\nAtenção: o Supabase pediu confirmação de e-mail. A pessoa só entra depois de confirmar.' : '') +
                '\n\n' + ultimoAcessoCriado, true);
            btnCopiar.style.display = 'inline-block';

            if (typeof enviarEmail === 'function') {
                enviarEmail(
                    email,
                    'Seu acesso à área do aluno foi criado',
                    '<p>Olá, ' + escaparHtml(nome) + '!</p>' +
                    '<p>Sua conta na área do aluno foi criada' +
                    (nomesCursos.length ? ' com acesso a: <strong>' + escaparHtml(nomesCursos.join(', ')) + '</strong>' : '') + '.</p>' +
                    '<p>Entre com este e-mail em: <a href="' + linkLogin + '">' + linkLogin + '</a>. ' +
                    'A senha será enviada pelo professor.</p>'
                );
            }

            ['novo-nome', 'novo-email', 'novo-telefone', 'novo-cargo', 'novo-senha'].forEach(function (id) {
                document.getElementById(id).value = '';
            });
            document.querySelectorAll('.novo-curso-check').forEach(function (c) { c.checked = false; });
        }

        await carregarUsuarios();
    } catch (err) {
        mostrarMsgNovoUsuario('Erro: ' + (err && err.message ? err.message : err), false);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Criar usuário';
    }
}
