
//import { CommitManager } from '/lib/bobber/service/commitManager.js';

import { downloadJson } from '/lib/bobber/utils/fileDownloader.js';

import toaster, { Logger } from '/lib/bobber/control/toaster/index.js';

"use strict";

const MAX_RECOVERY_COST = 15;


class DiffApplier {

	config = null;

	applyCost = 0;

	actions = { flat: {}, entitylist: {} };

	snapshotMap = new Map();

	constructor( config ){

		this.config = config;

		let { actions } = this;

		actions.flat['update'] = ( state, key, diff ) => {

			this.applyCost += 1;

			state[ key ] = diff[ key ];

		};

		actions.entitylist['add'] = ( state, key, elemOp ) => {

			this.applyCost += 2;

			if( !state[ key ].some( s => s.id === elemOp.id ) ){

				state[ key ].push({

					id: elemOp.id,

					...structuredClone( elemOp.d )

				});

			}

		};

		actions.entitylist['update'] = ( state, key, elemOp ) => {

			this.applyCost += 2;

			let elem = state[ key ].find( s => s.id === elemOp.id );

			if( elem && elemOp.d ){

				Object.keys( elemOp.d ).forEach( prop => {

					elem[ prop ] = elemOp.d[ prop ];

				});

			}

		};

		actions.entitylist['delete'] = ( state, key, elemOp ) => {

			this.applyCost += 2;

			state[ key ] = state[ key ].filter( s => s.id !== elemOp.id );

		};

		actions.entitylist['sort'] = ( state, key, elemOp ) => {

			this.applyCost += 5;

			let sortedElems = [];

			elemOp.ids.forEach( id => {

				let foundElem = state[ key ].find( s => s.id === id );

				if( foundElem ) sortedElems.push( foundElem );

			});

			// Добавляем те элементы, которые по какой-то причине не попали в список сортировки (на всякий случай)

			state[ key ].forEach( t => {

				if( !sortedElems.some( s => s.id === t.id ) ){

					sortedElems.push( t );

				}

			});

			state[ key ] = sortedElems;

		};

	}

	applyDiff( state, diff ){

		if( !diff ) return;
		
		let { actions, config } = this;

		Object.keys( diff ).forEach( key => {

			// 1. Обработка массивов с сущностями
			if( config.entitylist.includes( key ) ){

				state[ key ] ??= [];

				diff[ key ].forEach( elemOp => {

					actions.entitylist?.[ elemOp.a ]?.( state, key, elemOp );

				});

			} else

			// 2. Обработка плоских полей и плоских массивов
			{ // fields, flatList

				actions.flat['update']( state, key, diff );

			}

		});

	}

	snapshotForHead( head, snapshot = null ){

		if( snapshot ){

			this.snapshotMap.set( head, snapshot );

		} else {

			return this.snapshotMap.get( head );

		}

	}

}


export class CommitManager {

	db = null;

	tableName = null;

	config = null;

	constructor( dbService, tableName, config ){

		this.db = dbService;

		this.tableName = tableName;

		this.config = config;

		[ 'fields', 'flatList', 'entitylist' ].forEach( key => {

			if( key in config && !!config[ key ] ){

				config[ key ] = config[ key ].split( ',' ).map( s => s.trim() );

			} else {

				config[ key ] = [];

			}

		});

	}


	getCommitMap( commits ){

		let map = new Map();

		commits.forEach( s => map.set( s.id, s ) );

		return map;

	}

	isOrphanCommit( commit, commitsMap ){ // Проверка комита на сиротство, нет родителей в карте

		return commit.type === 1 && commit.parents.some( s => !commitsMap.has( s ) );

	}

	isOrphanHead( commit, commitsMap ){ // Проверка комита и всех его потомков на сиротство

		let queue = [ commit.id ];

		let orphans = [];

		while( queue.length > 0 ){

			let currentId = queue.shift();

			let currentCommit = commitsMap.get( currentId );

			orphans.push( currentCommit );

			if( this.isOrphanCommit( currentCommit, commitsMap ) ){

				orphans.forEach( s => {
					s.isOrphan = true
				});

				return true;

			} else {

				currentCommit.parents.forEach( s => queue.push( s ) );	

			}

		}

		return false;

	}

	getEntitySnapshot( entity ){ // Возвращаем полный снимок entity

		let { fields, flatList, entitylist } = this.config;

		let keys = [ ...fields, ...flatList, ...entitylist ];

		return keys.reduce( ( data, key ) => {

			if( entity !== undefined && entity !== null ){

				if( typeof entity[ key ] === 'object' ){

					data[ key ] = structuredClone( entity[ key ] );

				} else {

					data[key] = entity[ key ];

				}

			}

			return data;

		}, {} );

	}

	getEntityUncommittedDiff( entity, commits = [] ){

		let { config } = this;

		let result = { entity };

		let entityId = entity.id;

		if( commits.length === 0 ){

			result.isSnapshot = true;

			let type = 0;

			let snapshot = this.getEntitySnapshot( entity );

			result.commit = this.newCommit( { entityId, type, snapshot } );

		} else {

			let commitsMap = this.getCommitMap( commits );

			let heads = this.findHeadCommits( commits );

			if( heads.length > 1 ){

				heads = heads.filter( head => !this.isOrphanHead( head, commitsMap ) ); // Попытаемся убрать ветки сироты

				if( heads.length > 1 ){

					console.warn( `[ getEntityUncommittedDiff ] Обнаружены расходящиеся ветки коммитов (${heads.length}), вычисление отменено`);

					result.hasDivergentHeads = true;

					return result;

				}

			}

			let headCommit = heads[ 0 ];

			let applier = new DiffApplier( config );

			let recoveredState = this.recoverSnapshotForCommit( headCommit, commitsMap, applier );

			let diff = this.calculateDiffBetweenSnapshots( recoveredState, entity );

			if( diff ){

				result.isDifference = true;

				let parents = headCommit ? [ headCommit.id ] : []; // Новый коммит строго привязывается к вычисленной голове графа

				let type = 1;

				let snapshot = applier.applyCost > MAX_RECOVERY_COST ? this.getEntitySnapshot( entity ) : null;

				result.commit = this.newCommit( { entityId, type, parents, snapshot, diff } );

			}

		}

		return result;

	}


	newCommit( data ){

		let { tableName, config } = this;

		let { entityId, diff = null, snapshot = null, type, parents = [] } = data;

		return {
			id: crypto.randomUUID(),		// Уникальный ID коммита
			tableName: tableName,			// Имя таблицы
			entityId,						// Id проекта
			type: type,						// 0 = Полная версия, 1 = Дифф
			parents: parents,				// Массив ID предыдущих коммитов [ "parent-uuid" ]
			author: config.author,			// Автор
			createdAt: Date.now(),			// Метка времени
			diff,							// Изменения
			snapshot						// Снимок
		}

	}



	async saveAuthors( authors ){

		await this.db.send( 'SAVE_COMMIT_AUTHORS', { authors } );

	}


	async getEntityCommitsFoDisplay( entityId ){

		let entitiesCommits = await this.getEntitiesCommitsFoDisplay( [ entityId ] );

		let { commits = [] } = entitiesCommits[ entityId ] ?? {}; 

		return commits;

	}

	async getEntitiesCommitsFoDisplay( entityIds ){

		let { db, tableName } = this;

		let payload = { tableName, entityIds, forExport: false };

		let { entities } = await db.send( 'GET_ENTITIES_COMMITS', payload );

		// result -> { entities: { commits }, authors }

		return entities;

	}

	async getEntitiesCommitsFoExport( entityIds ){

		let { db, tableName } = this;

		let payload = { tableName, entityIds, forExport: true };

		let result = await db.send( 'GET_ENTITIES_COMMITS', payload );

		 // result -> { entities: { commits }, authors }

		console.log( '[getEntitiesCommitsFoExport]', result  );

		return result;

	}


	async saveUncommittedDiff( uncommittedDiff ){

		let { entity, isSnapshot, isDifference, commit } = uncommittedDiff;

		if( commit ){

			await this.saveCommits( [ commit ] );

			if( isSnapshot ){

				toaster.success( `Зафиксирован полный слепок: id:${commit.id}` );

			} else 

			if( isDifference ){

				let snapshotMessage = '';

				if( commit.snapshot ){

					await this.activateDiffSnapshotCommit( commit );

					snapshotMessage = `, зафиксирован полный слепок версии`;

				}

				toaster.success( `Зафиксирован коммит: id:${commit.id}${snapshotMessage}` );

			}

		} else {

			toaster.info( `Запись в историю отменена, изменения не найдены!` );

		}

	}

	async saveCommits( commits ){

		await this.db.send( 'SAVE_COMMITS', { commits } );

	}

	async activateDiffSnapshotCommit( commit ){

		// Чистить все 
		
		let { tableName, entityId } = commit;

		let excludeCommitId = commit.id;

		let payload = { tableName, entityId, excludeCommitId };

		await this.db.send( 'CLEAR_ENTITY_DIFF_SNAPSHOT', payload );

	}


	async deleteEntityCommits( entityId ){

		if( !entityId ) return;

		await this.deleteEntitiesCommits( [ entityId ] );

	}

	async deleteEntitiesCommits( entityIds ){

		if( !Array.isArray( entityIds ) || entityIds.length === 0 ) return;

		let { db, tableName } = this;

		await db.send( 'DELETE_ENTITIES_COMMITS', {

			tableName,

			entityIds

		});

	}


	async exportEntitiesToFile( entityIds ){

		let result = {};

		if( !entityIds || entityIds.length === 0 ){

			result.message = { type: 'error', text: "Не выбрано ни одного проекта для экспорта!" };

		} else {

			let { entities, authors } = await this.getEntitiesCommitsFoExport( entityIds );

			let commits = Object.keys( entities ).reduce( ( acc, key ) => {

				entities[ key ].commits.forEach( s => { acc.push( s.id ) } );

				return acc;

			}, [] );

			if( commits.length === 0 ){

				result.message = { type: 'info', text: "В выбранных проектах нет записей истории." };

			} else {

				let fileData = {
					author: this.config.author,
					exportedAt: Date.now(),
					entities,
					authors 
				};

				downloadJson( fileData, `history_${this.tableName}_[dateTimeLocale].json` );

				result.message = { type: 'success', text: `Экспортировано ${commits.length} коммитов!` };

			}

			Object.assign( result, entities, authors );

		}

		return result;

	}


	importHistoryFromFile(){

		return new Promise( ( resolve, reject ) => {

			let input = document.createElement( 'input' );

			input.type = 'file';
			input.accept = '.json';

			input.onchange = e => {

				let file = e.target.files[0];

				if( !file ) return;

				let reader = new FileReader();

				reader.onload = async event => {

					try {

						let fileData = JSON.parse( event.target.result );

						if( !fileData.commits || !Array.isArray( fileData.commits ) ){

							throw new Error( "Неверный формат файла истории коммитов." );

						}

						await this.saveCommits( fileData.commits );

						await this.saveAuthors( fileData.authors );

						toaster.success(`Успешно импортировано коммитов: ${fileData.commits.length}`);

						resolve( fileData.commits );

					} catch ( err ) {

						toaster.error(`Ошибка чтения файла: ${err.message}`);

						reject( err );

					}

				};

				reader.readAsText( file );

			};

			input.click();

		});

	}


	unionLocalCommitsAndImportedData( localCommits, importedDataList, entityId ){ // Объеденяет локальные комиты и импортированные данные коммитов

		let commitsMap = new Map();

		let incomingAuthorsMap = new Map();

		let imported = { // Импортированные данные

			commits: [],

			authors: []

		};

		localCommits.forEach( s =>{

			if( s.entityId === entityId ) commitsMap.set( s.id, s );

		});

		importedDataList.forEach( importedData => {

			let { entities, authors } = importedData;

			let commits = entities?.[ entityId ]?.commits ?? [];

			// У импорта нужно проставить авторов

			commits.forEach( s => {

				if( !commitsMap.has( s.id ) ){

					s.author = authors[ s.author ];

					imported.commits.push( s );

					commitsMap.set( s.id, s );

					incomingAuthorsMap.set( s.author.id, s.author );

				}

			});

		} );

		let commits = Array.from( commitsMap.values() ); // Полный список коммитов

		imported.authors = Array.from( incomingAuthorsMap.values() );

		return { commits, commitsMap, imported };

	}

	findLowestCommonAncestor( headA, headB, commitsMap ){ // Поиск общего предка ( A, B )

		if( headA.id === headB.id ) return headA;

		// Шаг 1: Собираем все ID коммитов, которые есть в истории ветки А
		let queueA = [ headA.id ];
		let visitedA = new Set();

		while( queueA.length > 0 ){

			let currentId = queueA.shift();

			if( !visitedA.has( currentId ) ){

				visitedA.add( currentId );

				let currentCommit = commitsMap.get( currentId );

				if( currentCommit && Array.isArray( currentCommit.parents ) ){

					currentCommit.parents.forEach( parentId => queueA.push( parentId ) );

				}

			}

		}

		// Шаг 2: Идем по истории ветки Б. Первый же узел, который есть в visitedA — наш LCA!
		let queueB = [ headB.id ];
		let visitedB = new Set();

		while ( queueB.length > 0 ) {

			let currentId = queueB.shift();

			if ( visitedA.has( currentId ) ) {

				return commitsMap.get( currentId ); // Нашли! Это ближайший общий предок

			}

			if ( !visitedB.has( currentId ) ) {

				visitedB.add( currentId );

				let currentCommit = commitsMap.get( currentId );

				if ( currentCommit && Array.isArray( currentCommit.parents ) ) {

					currentCommit.parents.forEach( parentId => queueB.push( parentId ) );

				}

			}

		}

		return null; // Если вообще нет общих предков

	}

	invalidateCacheSnapshotOnMerging( localHeads, unitedHeads, commitsMap ) { // Убирает невалидные слепки в коммитах при объединении веток

		let heads = [ ...localHeads, ...unitedHeads ];
		
		if( !Array.isArray( heads ) || heads.length == 0 ) return;

		let queue = [ ...heads.map( h => h.id ) ];

		let visited = new Set();

		while( queue.length > 0 ) {
 
			let currentId = queue.shift();

			if( visited.has( currentId ) ) continue;

			visited.add( currentId );

			let currentCommit = commitsMap.get( currentId );

			if( !currentCommit ) continue;

			// 🔥 ТОПОЛОГИЧЕСКИЙ СТОП-КРАН:
			// Если коммит имеет больше одного родителя — это ПЕРЕКРЁСТОК (мерж-коммит).
			// История ниже него уже была объединена и стабильна. Сюда пушить родителей НЕ нужно,
			// обход этой ветки вниз полностью прекращается, сохраняя древние оптимизационные слепки!
			if( currentCommit.parents.length > 1 ) continue;

			// Если это обычный дифф-коммит (type 1) на параллельной ветке — выжигаем токсичный слепок
			if( currentCommit.type === 1 && currentCommit.snapshot ) {
				
				console.log("Очистил currentCommit.snapshot");
				
				delete currentCommit.snapshot;
			
			}

			// Идём дальше вверх к предкам по линейной ветке
			if( Array.isArray( currentCommit.parents ) ) {
				currentCommit.parents.forEach( pId => queue.push( pId ) );
			}

		}

	}

	async mergeLocalCommitsAndImportedData( localEntitiesCommits, importedDataList, entitySnapshot ){

		let entityId = entitySnapshot.id;

		let outcome = {
			
			logger: new Logger()
			
		};

		let localCommits = localEntitiesCommits[ entityId ]?.commits ?? [];

		let localHeads = this.findHeadCommits( localCommits );

		if( localHeads.length > 1 ){

			// Попытаемся убрать ветки сироты

			let commitsMap = this.getCommitMap( localCommits );

			localHeads = localHeads.filter( head => !this.isOrphanHead( head, commitsMap ) );

			if( localHeads.length > 1 ){

				outcome.logger.danger( `[ Критическая ошибка импорта ]: В локальной базе обнаружено неразрешенные конфликты! Объедените ветки перед импортом.` );

				return outcome;

			}

		}

		let { commits, commitsMap, imported } = this.unionLocalCommitsAndImportedData( localCommits, importedDataList, entityId );


		let unitedHeads = this.findHeadCommits( commits );

		//console.log( '[ НАЧАЛЬНЫЕ ДАННЫЕ]', {
		//	commits: structuredClone( commits ),
		//	commitsMap: structuredClone( commitsMap ),
		//	unitedHeads: structuredClone( unitedHeads )
		//});


		this.invalidateCacheSnapshotOnMerging( localHeads, unitedHeads, commitsMap );

		let snapshotForLiveDbPatch = null;

		if( unitedHeads.length > 1 ){

			let baseCommitForLive = null; // Самая ранняя точка развилки, для определения слепка для изменения живых данных в базе

			let originalParentIds = unitedHeads.map( h => h.id );

			let mergeCommit = this.newCommit( { entityId, type: 1 } );

			let snapshotForCommit = ( ( map = new Map() ) => ( head ) => { // Кеш снимков для коммитов

				if( map.has( head ) ) return map.get( head );

				let snapshot = this.recoverSnapshotForCommit( head, commitsMap );

				map.set( head, snapshot );

				return snapshot;

			})();

			while( unitedHeads.length > 1 ){

				let [ winnerHead, loserHead, ...othersHead ] = unitedHeads;

				// snapshotWinner, snapshotLoser
				let snapshotWinner = snapshotForCommit( winnerHead );
				let snapshotLoser  = snapshotForCommit( loserHead );

				if( !snapshotWinner || !snapshotLoser ){

					let validHeads = [ winnerHead, loserHead ].filter( head => snapshotForCommit( head ) );

					unitedHeads = [ ...validHeads, ...othersHead ];

					continue;

				}

				// baseCommit, snapshot
				let baseCommit = this.findLowestCommonAncestor( winnerHead, loserHead, commitsMap ); // Общий предок

				if( !baseCommit ){

					outcome.logger.danger( `[ Критическая ошибка импорта ]: Отсутствует предок между ветками!` );

					return outcome;

				}

				baseCommitForLive = baseCommitForLive ? this.findLowestCommonAncestor( baseCommitForLive, baseCommit, commitsMap ) : baseCommit;

				let snapshotBase   = snapshotForCommit( baseCommit );

				// mergeDiff
				let mergeDiff = this.calculateMergeDiff( snapshotBase, snapshotWinner, snapshotLoser ) ?? {};

				mergeCommit.diff = mergeDiff;


				//--
				let winnerParents = winnerHead.id === mergeCommit.id ? winnerHead.parents : [ winnerHead.id ];

				mergeCommit.parents = [ ...winnerParents, loserHead.id ];


				commitsMap.set( mergeCommit.id, mergeCommit );

				unitedHeads.splice( 0, 2, mergeCommit );

			}

			if( mergeCommit.parents.length > 0 ){

				commits.push( mergeCommit );

				imported.commits.push( mergeCommit );

				snapshotForLiveDbPatch = this.recoverSnapshotForCommit( baseCommitForLive, commitsMap );

			}

		} else 

		if( unitedHeads.length < 1 ) {

			outcome.logger.danger( `[ Критическая ошибка импорта ]: После объеденения локальных данных и данных импорта обнаружены ошибки.` );

			return outcome;

		}

		 // Слепок локальной истории до импорта
		 let snapshotBeforeImport = this.recoverSnapshotForCommit( localHeads[ 0 ], commitsMap );

		// Cлепок после импорта
		let snapshotAfterMerge = this.recoverSnapshotForCommit( unitedHeads[ 0 ], commitsMap );

		// Дельта изменений: что нового принес импорт относительно локальной базы
		let incomingHistoryDiff = this.calculateDiffBetweenSnapshots( snapshotBeforeImport, snapshotAfterMerge );

		// Изменения которые нужно внести в локальную версию объекта в SQLite
		let liveDiff = this.calculateLiveDbPatchByDiff( incomingHistoryDiff, snapshotForLiveDbPatch || snapshotBeforeImport , entitySnapshot );


		Object.assign( outcome, { commits, imported, liveDiff } );

		return outcome;

	}


	recoverSnapshotForCommit( commit, commitsMap, applier = null ){ // Строит snapshot для переданного коммита

		if( !commit ) return {};


		if( this.isOrphanHead( commit, commitsMap ) ){

			console.warn(`[recoverSnapshot] Пропущен коммит с потерянным родителем: id:${commit.id}`);

			return null; // Возвращаем null как маркер невозможности построить слепок

		};


		// Шаг 1. Если у коммита уже есть физический snapshot — это наша идеальная точка отсчета!
		if( commit.snapshot ){

			return structuredClone( commit.snapshot );

		}


		let { config } = this;

		if( !applier ) applier = new DiffApplier( config );

		// Шаг 2. При рекурсивном восстановлении уже полученные ранее snapshot будут записаны в applier
		let applierSnapshot = applier.snapshotForHead( commit );

		if( applierSnapshot ) return applierSnapshot;


		// Шаг 3. Коммиты мержи восстанавливаем последовательным объединением родителей. Линейные накатывают свой диф на родителя
		let parents = structuredClone( commit.parents );

		let finalSnapshot = null;

		while( parents.length > 0 ){

			let headA = commitsMap.get( parents[ 0 ] );

			let headB = commitsMap.get( parents[ 1 ] );

			let snapshotA = this.recoverSnapshotForCommit( headA, commitsMap, applier );

			let snapshotBase = null;

			let diffMerge = null;

			if( headB ){

				let snapshotB = this.recoverSnapshotForCommit( headB, commitsMap, applier );

				let lca = this.findLowestCommonAncestor( headA, headB, commitsMap );

				snapshotBase = finalSnapshot = this.recoverSnapshotForCommit( lca, commitsMap, applier );

				diffMerge = this.calculateMergeDiff( snapshotBase, snapshotA, snapshotB );

			} else {

				snapshotBase = finalSnapshot = this.recoverSnapshotForCommit( headA, commitsMap, applier );

				diffMerge = commit.diff;

			}

			if( snapshotBase && diffMerge ){

				applier.applyDiff( snapshotBase, diffMerge );

			}

			applier.snapshotForHead( headA, snapshotBase );

			parents.splice( 0, 2, headA.id);

			if( parents.length == 1 ) break;

		}

		applier.snapshotForHead( commit, finalSnapshot );

		return finalSnapshot;

	}

	calculateMergeDiff( snapshotBase, snapshotWinner, snapshotLoser ) { // Возвращает дифф на основании двух snapshot

		let diff = {};

		// =================================================================
		// 1. Обработка плоских полей (fields) и плоских массивов (flatList)
		// =================================================================
		let allFlatKeys = new Set([
			...this.config.fields,
			...this.config.flatList
		]);

		allFlatKeys.forEach( key => {
			let valBase   = snapshotBase[key];
			let valWinner = snapshotWinner[key];
			let valLoser  = snapshotLoser[key];

			let strBase   = JSON.stringify(valBase);
			let strWinner = JSON.stringify(valWinner);
			let strLoser  = JSON.stringify(valLoser);

			let isWinnerChanged = ( strWinner !== strBase );
			let isLoserChanged  = ( strLoser !== strBase );

			if( isWinnerChanged && isLoserChanged ){ // Конфликт: Изменили оба. Побеждает Winner по времени

				diff[ key ] = structuredClone( valWinner );

			} else

			if( isWinnerChanged ){ // Изменил только победитель

				diff[ key ] = structuredClone( valWinner );

			} else

			if(isLoserChanged){ // Изменил только проигравший (конфликта нет, забираем)

				diff[ key ] = structuredClone( valLoser );

			}

		});

		// =================================================================
		// 2. Обработка списков дочерних сущностей ( entitylist )
		// =================================================================
		this.config.entitylist.forEach( arrayKey => {

			let baseArr   = snapshotBase[arrayKey] || [];
			let winnerArr = snapshotWinner[arrayKey] || [];
			let loserArr  = snapshotLoser[arrayKey] || [];

			let arrayChanges = [];

			// Собираем все уникальные ID записей со всех трех сторон
			let allEntityIds = new Set([
				...baseArr.map(e => e.id),
				...winnerArr.map(e => e.id),
				...loserArr.map(e => e.id)
			]);

			allEntityIds.forEach( id => {

				let eBase   = baseArr.find(   e => e.id === id );
				let eWinner = winnerArr.find( e => e.id === id );
				let eLoser  = loserArr.find(  e => e.id === id );

				if( !eBase ){ // А: Новая сущность (отсутствовала в базе)

					if( eWinner && eLoser ){ // Добавили оба с одинаковым ID -> мержим внутренности, Winner в приоритете

						let mergedData = structuredClone( eWinner );

						Object.keys( eLoser ).forEach( prop => {

							if( eWinner[ prop ] === undefined && eLoser[ prop ] !== undefined){

								mergedData[ prop ] = structuredClone( eLoser[ prop ] );

							}

						});

						arrayChanges.push( { a: 'add', id, d: mergedData } );

					} else

					if( eWinner ){ // Добавил только победитель

						arrayChanges.push( { a: 'add', id, d: structuredClone( eWinner ) } );

					} else

					if ( eLoser ){ // Добавил только проигравший

						arrayChanges.push({ a: 'add', id, d: structuredClone(eLoser) });

					}

					return;

				}

				if( eBase && ( !eWinner || !eLoser ) ){ // Б: Удаление сущности

					if( !eWinner ){ // Победитель удалил таску -> удаление

						arrayChanges.push( { a: 'delete', id } );

					} else

					if( !eLoser && eWinner ){ // Проигравший удалил, а Победитель её менял -> ОСТАВЛЯЕМ с изменениями Победителя!

						let isWinnerChanged = ( JSON.stringify( eBase ) !== JSON.stringify( eWinner ) );

						if( isWinnerChanged ){

							// Рассчитываем точечный дифф изменений Победителя относительно базы
							let itemDiff = {};

							Object.keys(eWinner).forEach( prop => {

								if( eWinner[prop] !== eBase[prop] ){

									itemDiff[prop] = structuredClone(eWinner[prop]);

								}

							});

							arrayChanges.push( { a: 'update', id, d: itemDiff } );

						} else {

							// Если Победитель её не трогала, а Проигравший удалил — тогда удаляем
							arrayChanges.push( { a: 'delete', id } );

						}

					}

					return;

				}

				if( eBase && eWinner && eLoser ){ // В: Модификация существующей во всех ветках сущности

					let itemDiff = {};

					let allProps = new Set([
						...Object.keys( eBase ),
						...Object.keys( eWinner ),
						...Object.keys( eLoser )
					]);

					allProps.forEach( prop => {

						let pBase   = eBase[ prop ];
						let pWinner = eWinner[ prop ];
						let pLoser  = eLoser[ prop ];

						let isWinPropChanged = ( pWinner !== pBase );
						let isLosPropChanged = ( pLoser !== pBase );

						if( isWinPropChanged && isLosPropChanged ){ // Пересечение/Конфликт полей -> Побеждает Winner

							itemDiff[ prop ] = structuredClone( pWinner );

						} else

						if( isWinPropChanged ){ // Изменил только победитель

							itemDiff[ prop ] = structuredClone( pWinner );

						} else

						if( isLosPropChanged ){ // Изменил только проигравший

							itemDiff[ prop ] = structuredClone( pLoser );

						}

					});

					if( Object.keys( itemDiff ).length > 0 ){

						arrayChanges.push( { a: 'update', id, d: itemDiff } );

					}

				}

			});

			if( arrayChanges.length > 0 ){

				diff[ arrayKey ] = arrayChanges;

			}

		});

		return Object.keys( diff ).length > 0 ? diff : null;

	}

	findHeadCommits( commits ) { // Ищет головы в списке коммитов

		// Головы — это те коммиты, чьи ID никто не указал в качестве родителя

		if( !Array.isArray( commits ) || commits.length === 0 ) return [];

		let parentIds = new Set();

		commits.forEach( s => {

			if( Array.isArray( s.parents ) ) {

				s.parents.forEach( pId => parentIds.add( pId ) );

			}

		});

		let heads = commits.filter( s => !parentIds.has( s.id ) );

		heads.sort( ( a, b ) => {

			if( b.createdAt !== a.createdAt ){

				// Сначала по времени создания

				return b.createdAt - a.createdAt;

			}

			// Если время одинаковое, то по id

			return b.id.localeCompare( a.id );

		});

		return heads;

	}

	calculateDiffBetweenSnapshots( oldData, newData ){ // Вычисляет разницу между двумя snapshot

		if( !oldData || !newData ) return null;
		
		let { config } = this;

		let changes = {};

		config.fields.forEach( checkChangesFields );

		config.flatList.forEach( checkChangesFlatList ); 

		config.entitylist.forEach( checkChangesEntitylist ); 

		function checkChangesFields( field ){

			if( oldData[ field ] !== newData[ field ] ){

				changes[ field ] = newData[ field ];

			}

		}

		function checkChangesFlatList( field ){

			if( JSON.stringify( oldData[ field ] || [] ) !== JSON.stringify( newData[ field ] || [] ) ){

				changes[ field ] = newData[ field ];

			}

		}

		function checkChangesEntitylist( field ){

			if( JSON.stringify( oldData[ field ] || [] ) !== JSON.stringify( newData[ field ] || [] ) ){

				let oldList = oldData[field] || [];

				let newList = newData[field] || [];

				let fieldChanges = [];

				newList.forEach( newEntity => {

					let oldEntity = oldList.find( s => s.id === newEntity.id );

					if( !oldEntity ){

						let { id, ...d } = newEntity;

						fieldChanges.push( { a: 'add', id, d } );

					} else {

						let itemDiff = {};

						Object.keys( newEntity ).forEach( prop => {

							if( JSON.stringify( oldEntity[ prop ] ) !== JSON.stringify( newEntity[ prop ] ) ){

								itemDiff[ prop ] = newEntity[ prop ];

							}

						});

						if( Object.keys( itemDiff ).length > 0 ){

							fieldChanges.push( { a: 'update', id: newEntity.id, d: itemDiff } );

						}

					}

				});

				oldList.forEach( oldEntity => {

					if( !newList.some( s => s.id === oldEntity.id ) ){

						fieldChanges.push( { a: 'delete', id: oldEntity.id } );

					}

				});

				// 🔥 ИДЕАЛЬНЫЙ ГИТ-ФИКС СОРТИРОВКИ КОММИТОВ:
				if( oldList.length > 0 && newList.length > 0 ){

					let oldIds = oldList.map( s => s.id );
					let fullNewIds = newList.map( s => s.id );

					// 1. Строим базовый порядок: берем старые ID, но ОСТАВЛЯЕМ ТОЛЬКО ТЕ, которые выжили в новом списке
					let defaultOrder = oldIds.filter( id => fullNewIds.includes( id ) );

					// 2. Дописываем новые (добавленные) элементы в самый конец, как и раньше
					fullNewIds.forEach( id => {
						if( !defaultOrder.includes( id ) ) {
							defaultOrder.push( id );
						}
					});

					// 3. Если итоговый порядок на UI (fullNewIds) отличается от дефолтного (defaultOrder),
					// значит пользователь явно перетащил таску мышкой (подтянул наверх)! Генерируем коммит sort.
					if( JSON.stringify( fullNewIds ) !== JSON.stringify( defaultOrder ) ){

						let isAlreadySorted = fieldChanges.some( s => s.a === 'sort' );

						if( !isAlreadySorted ){

							fieldChanges.push( { a: 'sort', ids: fullNewIds } );

						}

					}

				}

				if( fieldChanges.length > 0 ){

					changes[ field ] = fieldChanges;

				}

			}

		}

		return Object.keys( changes ).length > 0 ? changes : null;

	}


	calculateLiveDbPatchByDiff( incomingDiff, snapshotForLiveDbPatch, currentLiveState ) { // Собирает изменения которые нужно внести в текущую версию объекта после импорта

		let liveDiff = {};
		
		let { config } = this;

		if( !incomingDiff ) return null;

		// 1. Фильтруем плоские поля (fields, flatList)
		Object.keys( incomingDiff ).forEach( key => {

			if( config.fields.includes( key ) || config.flatList.includes( key ) ){

				let isLiveChanged = ( JSON.stringify( currentLiveState[ key ] ) !== JSON.stringify( snapshotForLiveDbPatch[ key ] ) );

				if( !isLiveChanged ){

					liveDiff[ key ] = structuredClone( incomingDiff[ key ] );

				}

			}

		});

		// 2. Универсальная фильтрация списков дочерних сущностей (entitylist)
		config.entitylist.forEach( arrayKey => {

			let diffOps = incomingDiff[ arrayKey ];

			if( !Array.isArray( diffOps ) ) return;

			let liveArr  = currentLiveState[ arrayKey ] || [];
			let scoreArr = snapshotForLiveDbPatch[ arrayKey ] || [];
			let arrayChanges = [];

			diffOps.forEach( op => {

				let id = op.id;
				let eLive  = liveArr.find( t => t.id === id );
				let eScore = scoreArr.find( t => t.id === id );

				// Проверяем, менялась ли сущность локально в живой базе
				let isSubEntityLiveChanged = ( JSON.stringify( eLive ) !== JSON.stringify( eScore ) );

				if( op.a === 'add' ){

					if( !eLive ){

						arrayChanges.push( structuredClone( op ) );

					}

				} else 

				if( op.a === 'update' ){

					if( eLive && !isSubEntityLiveChanged ){

						arrayChanges.push( structuredClone( op ) );

					}

				} else

				if( op.a === 'delete' ){

					if( eLive && !isSubEntityLiveChanged ){

						arrayChanges.push( structuredClone( op ) );

					}

				} else

				if( op.a === 'sort' ){
					
					// 1. Извлекаем ID только тех чеков, которые были общими в точке развилки
					let baseIds = scoreArr.map( s => s.id );

					// 2. Смотрим, в каком порядке эти базовые чеки стоят у Сани в живой базе прямо сейчас
					let liveBaseIds = liveArr.filter( s => baseIds.includes( s.id ) ).map( s => s.id );

					// 3. Смотрим, в каком порядке они стояли в базе развилки изначально
					let originalBaseIds = baseIds.filter( id => liveBaseIds.includes( id ) );

					// 4. Сверяем: если Саня порядок базовых чеков не менял (строки совпали),
					// значит, он их не сортировал на экране, и мы имеем полное право 
					// пропустить прилетевший из истории "sort"! Длина массивов при этом вообще не важна!
					let isLiveOrderChanged = JSON.stringify( liveBaseIds ) !== JSON.stringify( originalBaseIds );

					if( !isLiveOrderChanged ){

						arrayChanges.push( structuredClone( op ) );

					}

					return;

				}

			});

			if( arrayChanges.length > 0 ){

				liveDiff[ arrayKey ] = arrayChanges;

			}

		});

		return Object.keys( liveDiff ).length > 0 ? liveDiff : null;

	}

	applyLiveDbPatch( currentLiveState, liveDiff ){ // Применяет к объекту изменения полученные в методе calculateLiveDbPatchByDiff

		if( liveDiff ){

			let applier = new DiffApplier( this.config );

			applier.applyDiff( currentLiveState, liveDiff );

		}

	}


	

}