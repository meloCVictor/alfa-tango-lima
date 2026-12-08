let cursos = [];
let slugEditadoManualmente = false;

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

    const box = document.getElementById('box-novo-curso');
    document.getElementById('btn-toggle-novo-curso').addEventListener('click', function () {
        const abrindo = box.style.display === 'none';
        box.style.display = abrindo ? 'block' : 'none';
        if (abrindo) preencherPixPadrao();
    });

    // O slug acompanha o nome até o admin editar o slug à mão
    document.getElementById('curso-nome').addEventListener('input', function () {
        if (!slugEditadoManualmente) {
            document.getElementById('curso-slug').value = gerarSlug(this.value);
        }
    });
    document.getElementById('curso-slug').addEventListener('input', function () {
        slugEditadoManualmente = this.value.trim() !== '';
    });

    document.getElementById('btn-criar-curso').addEventListener('click', criarCurso);

    await carregarCursos();
});

function escaparHtml(valor) {
    return String(valor === null || valor === undefined ? '' : valor)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function gerarSlug(texto) {
    return texto
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function formatarPreco(valor) {
    if (valor === null || valor === undefined || valor === '') return 'sem preço';
    return 'R$ ' + Number(valor).toFixed(2).replace('.', ',');
}

async function carregarCursos() {
    const lista = document.getElementById('lista-cursos');
    lista.innerHTML = '<p style="color: var(--cinza-claro);">Carregando cursos...</p>';

    const { data, error } = await supabaseClient
        .from('cursos')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        lista.innerHTML = '<p style="color: var(--vermelho-urgencia);">Erro ao carregar cursos: ' + escaparHtml(error.message) + '</p>';
        return;
    }

    cursos = data || [];

    if (cursos.length === 0) {
        lista.innerHTML = '<p style="color: var(--cinza-claro);">Nenhum curso cadastrado ainda.</p>';
        return;
    }

    lista.innerHTML = '';
    cursos.forEach(function (curso) {
        const ativo = curso.ativo !== false;
        const vendavel = curso.valor && curso.pix_chave;

        let situacao;
        if (!ativo) {
            situacao = '<span style="color: var(--cinza-claro);">⏸ Inativo: não aparece na vitrine e não aceita inscrição nova. Quem já tem matrícula continua acessando.</span>';
        } else if (vendavel) {
            situacao = '<span style="color: #16a34a;">✓ Ativo e à venda na área do aluno</span>';
        } else {
            situacao = '<span style="color: var(--vermelho-urgencia);">Ativo, mas sem preço/PIX: não dá para comprar pela área do aluno</span>';
        }

        const card = document.createElement('div');
        card.className = 'card';
        card.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 16px;' + (ativo ? '' : ' opacity: 0.75;');
        card.innerHTML =
            '<div style="flex: 1;">' +
                '<strong style="color: var(--verde-escuro);">' + escaparHtml(curso.nome) + '</strong>' +
                '<span style="font-size: 0.75rem; background: var(--verde-claro); color: var(--verde-principal); padding: 2px 8px; border-radius: 50px; margin-left: 8px;">' + escaparHtml(curso.slug) + '</span>' +
                '<span style="font-size: 0.75rem; color: white; padding: 2px 8px; border-radius: 50px; margin-left: 6px; background: ' + (ativo ? 'var(--verde-principal)' : '#999') + ';">' + (ativo ? 'ativo' : 'inativo') + '</span><br>' +
                '<span style="font-size: 0.85rem; color: var(--cinza-claro);">' +
                    formatarPreco(curso.valor) +
                    (curso.pix_chave ? ' · PIX ' + escaparHtml(curso.pix_chave) : ' · sem chave PIX') +
                    (curso.whatsapp_numero ? ' · WhatsApp ' + escaparHtml(curso.whatsapp_numero) : '') +
                '</span><br>' +
                '<span style="font-size: 0.8rem; font-weight: 700;">' + situacao + '</span>' +
            '</div>';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = ativo ? 'Desativar' : 'Ativar';
        btn.style.cssText = 'padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; border: none; color: white; flex-shrink: 0; background: ' +
            (ativo ? 'var(--vermelho-urgencia)' : 'var(--verde-principal)') + ';';
        btn.addEventListener('click', function () {
            alternarAtivo(curso, btn);
        });

        card.appendChild(btn);
        lista.appendChild(card);
    });
}

async function alternarAtivo(curso, btn) {
    const ativoAgora = curso.ativo !== false;
    if (ativoAgora && !confirm('Desativar "' + curso.nome + '"?\n\nEle some da vitrine e para de aceitar inscrições. Quem já tem matrícula continua acessando as aulas.')) return;

    btn.disabled = true;
    btn.textContent = 'Salvando...';

    const { error } = await supabaseClient
        .from('cursos')
        .update({ ativo: !ativoAgora })
        .eq('id', curso.id);

    if (error) {
        const semColuna = /ativo/i.test(error.message) && /column|schema/i.test(error.message);
        alert(semColuna
            ? 'A coluna "ativo" ainda não existe no banco. Rode o SQL de migração no Supabase (supabase/schema.sql) e tente de novo.'
            : 'Erro ao atualizar: ' + error.message);
        btn.disabled = false;
        btn.textContent = ativoAgora ? 'Desativar' : 'Ativar';
        return;
    }

    await carregarCursos();
}

// Reaproveita os dados de PIX/WhatsApp do curso mais recente para não precisar digitar tudo de novo
function preencherPixPadrao() {
    const base = cursos.find(function (c) { return c.pix_chave; });
    if (!base) return;

    const campos = {
        'curso-pix-chave': base.pix_chave,
        'curso-pix-nome': base.pix_nome,
        'curso-pix-cidade': base.pix_cidade,
        'curso-whatsapp': base.whatsapp_numero
    };
    Object.keys(campos).forEach(function (id) {
        const el = document.getElementById(id);
        if (!el.value && campos[id]) el.value = campos[id];
    });
}

function mostrarMsgCurso(texto, sucesso) {
    const msg = document.getElementById('curso-msg');
    msg.textContent = texto;
    msg.style.display = 'block';
    msg.style.background = sucesso ? '#e8f5ed' : '#fdecea';
    msg.style.color = sucesso ? '#16a34a' : '#dc3545';
    msg.style.border = '1px solid ' + (sucesso ? '#c3e6cb' : '#f5c6cb');
}

async function criarCurso() {
    const btn = document.getElementById('btn-criar-curso');
    const nome = document.getElementById('curso-nome').value.trim();
    const slug = gerarSlug(document.getElementById('curso-slug').value.trim() || nome);
    const valorTexto = document.getElementById('curso-valor').value.trim().replace(',', '.');
    const valor = valorTexto === '' ? null : Number(valorTexto);

    if (!nome) {
        mostrarMsgCurso('Informe o nome do curso.', false);
        return;
    }
    if (!slug) {
        mostrarMsgCurso('Informe um slug válido (letras, números e hífen).', false);
        return;
    }
    if (valor !== null && (isNaN(valor) || valor < 0)) {
        mostrarMsgCurso('Preço inválido.', false);
        return;
    }

    const novoCurso = {
        nome: nome,
        slug: slug,
        valor: valor,
        pix_chave: document.getElementById('curso-pix-chave').value.trim() || null,
        pix_nome: document.getElementById('curso-pix-nome').value.trim() || null,
        pix_cidade: document.getElementById('curso-pix-cidade').value.trim() || null,
        whatsapp_numero: document.getElementById('curso-whatsapp').value.replace(/\D/g, '') || null
    };

    btn.disabled = true;
    btn.textContent = 'Criando...';

    const { error } = await supabaseClient.from('cursos').insert(novoCurso);

    btn.disabled = false;
    btn.textContent = 'Criar curso';

    if (error) {
        const slugDuplicado = error.code === '23505' || /duplicate|unique/i.test(error.message);
        mostrarMsgCurso(slugDuplicado
            ? 'Já existe um curso com o slug "' + slug + '". Escolha outro.'
            : 'Erro ao criar curso: ' + error.message, false);
        return;
    }

    mostrarMsgCurso('✅ Curso "' + nome + '" criado.\n' +
        'Para vender por uma landing page própria, use CURSO_SLUG: \'' + slug + '\' no PAGE_CONFIG da página.\n' +
        'As aulas (módulos) desse curso ainda precisam ser cadastradas no Supabase.', true);

    ['curso-nome', 'curso-slug', 'curso-valor'].forEach(function (id) {
        document.getElementById(id).value = '';
    });
    slugEditadoManualmente = false;

    await carregarCursos();
}
