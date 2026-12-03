import { Dialog as SheetPrimitive } from 'bits-ui';
import Content from './sheet-content.svelte';

const Root = SheetPrimitive.Root;
const Trigger = SheetPrimitive.Trigger;
const Close = SheetPrimitive.Close;
const Title = SheetPrimitive.Title;
const Description = SheetPrimitive.Description;

export {
	Trigger,
	Content,
	Title,
	Close,
	Description,
	Root,
	Root as Sheet,
	Trigger as SheetTrigger,
	Close as SheetClose,
	Content as SheetContent,
	Title as SheetTitle,
	Description as SheetDescription
};
