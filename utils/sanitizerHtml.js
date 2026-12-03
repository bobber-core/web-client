
//import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';

"use strict";

// 1. Белый список разрешенных тегов для разных ситуаций
const PRESETS = {

	// Для простого текста (жирный, курсив, абзацы)
	TEXT_ONLY: ['B', 'I', 'EM', 'STRONG', 'P', 'BR', 'SPAN', 'DIV' ],

	// Для полноценного контента (с картинками и ссылками)
	RICH_CONTENT: [ 'B', 'I', 'EM', 'STRONG', 'P', 'BR', 'SPAN', 'DIV', 'LABEL', 'A', 'IMG', 'UL', 'OL', 'LI' ]

};

// 2. Белый список разрешенных атрибутов для конкретных тегов
const ALLOWED_ATTRIBUTES = {

	'*': [ 'class', 'data-area' ],
	
	'A': [ 'href', 'target', 'title' ],

	'IMG': [ 'src', 'alt', 'width', 'height' ],

};

// 3. Черный список опасных протоколов в ссылках (защита от href="javascript:...")
const BLOCKED_PROTOCOLS = [ 'javascript:', 'data:', 'vbscript:' ];


export function sanitizerHtml( dirtyHtml, presetName = 'RICH_CONTENT' ){

	if( !dirtyHtml ) return '';

	let allowedTags = PRESETS[ presetName ] || PRESETS.TEXT_ONLY;

	// Парсим строку через встроенный нативный DOMParser
	let parser = new DOMParser();

	let doc = parser.parseFromString( dirtyHtml, 'text/html' );

	// Выбираем все элементы, которые получились при парсинге
	let nodes = doc.body.querySelectorAll( '*' );

	nodes.forEach( node => {

		let tagName = node.tagName;

		// Шаг 1: Если тега нет в белом списке — удаляем его целиком
		if( !allowedTags.includes( tagName ) ){

			node.remove();

			return;

		}

		// Шаг 2: Проверяем и чистим атрибуты у выживших тегов
		let attrs = Array.from( node.attributes );

		let allowedAttrsForTag = [ ...( ALLOWED_ATTRIBUTES[ tagName ] || [] ), ...ALLOWED_ATTRIBUTES[ '*' ] ];
		

		attrs.forEach( attr => {

			let attrName = attr.name.toLowerCase();
			let attrValue = attr.value.trim().toLowerCase();

			// Если атрибут не разрешен для этого тега - удаляем
			if( !allowedAttrsForTag.includes( attrName ) ){

				node.removeAttribute(attr.name);

				return;

			}

			// Шаг 3: Дополнительная проверка для ссылок и картинок ( защита от скрытых скриптов )
			if( ( attrName === 'href' || attrName === 'src') ){

				let isDangerous = BLOCKED_PROTOCOLS.some( s => attrValue.startsWith( s ) );

				if( isDangerous ) node.removeAttribute( attr.name ); // Удаляем опасный адрес

			}
		});

	});

	return doc.body.innerHTML;

}