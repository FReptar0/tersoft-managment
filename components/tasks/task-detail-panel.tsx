"use client"

import React, { useState, useEffect } from "react"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Calendar as CalendarComponent } from "@/components/ui/calendar"
import { Progress } from "@/components/ui/progress"
import { TaskStatusBadge } from "./task-status-badge"
import { TaskPriorityBadge } from "./task-priority-badge"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Save,
  X,
  Send,
  User,
  Calendar,
  Clock,
  FileText,
  Hash,
  Trash2,
  Building2,
  Plus,
  ArrowRight,
  Link2,
  MessageSquare,
  ChevronsUpDown,
  Check,
  Lock,
} from "lucide-react"
import { format } from "date-fns"
import { parseDate } from "@/lib/time-utils"
import { sileo } from "sileo"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { AddDependencyDialog } from "./add-dependency-dialog"
import { AddToReportDialog } from "./add-to-report-dialog"
import { TaskReportBadge } from "./task-report-badge"

type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

type Task = {
  id: string
  name: string
  description: string | null
  wbsCode: string | null
  status: TaskStatus
  priority: TaskPriority
  progress: number
  startDate: string | null
  endDate: string | null
  completedAt: string | null
  parentTaskId: string | null
  assignee: {
    id: string
    name: string
    email: string
  } | null
  client: {
    id: string
    name: string
    type: string
  } | null
  contact: {
    id: string
    name: string
    email: string | null
  } | null
  requestedBy: {
    id: string
    name: string
    email: string | null
  } | null
  creator: {
    id: string
    name: string
    email: string
  }
  parentTask: {
    id: string
    name: string
    wbsCode: string | null
  } | null
  project: {
    id: string
    name: string
    client: {
      id: string
      name: string
    }
  }
  _count: {
    subtasks: number
  }
  dependencies?: Array<{
    id: string
    predecessorId: string
    dependencyType: string
    lagDays: number
    predecessor: {
      id: string
      name: string
      wbsCode: string | null
      startDate: string | null
      endDate: string | null
    }
  }>
  dependents?: Array<{
    id: string
    dependentId: string
    dependencyType: string
    lagDays: number
    dependent: {
      id: string
      name: string
      wbsCode: string | null
      startDate: string | null
      endDate: string | null
    }
  }>
  createdAt?: string
  updatedAt?: string
}

type Comment = {
  id: string
  content: string
  createdAt: string
  user: {
    id: string
    name: string
    email: string
  }
}

type TaskDetailPanelProps = {
  task: Task | null
  tasks: Task[]
  isOpen: boolean
  onClose: () => void
  onUpdate: () => void
  onDelete?: (taskId: string) => void
  projectId: string
  onTaskNavigate: (task: Task) => void
}

export function TaskDetailPanel({
  task,
  tasks,
  isOpen,
  onClose,
  onUpdate,
  onDelete,
  projectId,
  onTaskNavigate,
}: TaskDetailPanelProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [comments, setComments] = useState<Comment[]>([])
  const [newComment, setNewComment] = useState("")
  const [isLoadingComments, setIsLoadingComments] = useState(false)
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string }>>([])
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [assignmentMode, setAssignmentMode] = useState<"consultant" | "client">("consultant")
  const [projectClient, setProjectClient] = useState<{ id: string; name: string; type: string } | null>(null)
  const [project, setProject] = useState<{ type: "INTERNAL" | "IMPLEMENTATION" | null; status: "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED" } | null>(null)
  const [clientContacts, setClientContacts] = useState<Array<{ id: string; name: string; email: string | null }>>([])
  const [isAddDependencyDialogOpen, setIsAddDependencyDialogOpen] = useState(false)
  const [isAddToReportDialogOpen, setIsAddToReportDialogOpen] = useState(false)
  const [mobileTab, setMobileTab] = useState<"details" | "activity">("details")
  const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false)
  const [requestedByPopoverOpen, setRequestedByPopoverOpen] = useState(false)
  const [contactPopoverOpen, setContactPopoverOpen] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    wbsCode: "",
    status: "TODO" as TaskStatus,
    priority: "MEDIUM" as TaskPriority,
    startDate: "",
    endDate: "",
    progress: 0,
    assigneeId: "",
    clientId: "",
    contactId: "",
    requestedById: "",
  })

  // Fetch users for assignment
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await fetch("/api/users/assignable")
        if (response.ok) {
          const data = await response.json()
          console.log("Fetched assignable users:", data)
          setUsers(Array.isArray(data) ? data : [])
        }
      } catch (error) {
        console.error("Error fetching users:", error)
      }
    }
    if (isOpen) {
      fetchUsers()
    }
  }, [isOpen])

  // Fetch project client and project data
  useEffect(() => {
    const fetchProjectClient = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}`)
        if (response.ok) {
          const data = await response.json()
          setProjectClient(data.client)
          setProject({ type: data.type, status: data.status })
        }
      } catch (error) {
        console.error("Error fetching project client:", error)
      }
    }
    if (isOpen && projectId) {
      fetchProjectClient()
    }
  }, [isOpen, projectId])

  // Fetch contacts for the selected task client (not project client!)
  useEffect(() => {
    const fetchContactsForClient = async (clientId: string) => {
      try {
        console.log(`[TaskDetailPanel] Fetching contacts for client ID: ${clientId}`)
        const contactsResponse = await fetch(`/api/clients/${clientId}/contacts`)
        if (contactsResponse.ok) {
          const contactsData = await contactsResponse.json()
          // Handle both array and object formats
          const contacts = Array.isArray(contactsData)
            ? contactsData
            : (contactsData.contacts || [])

          console.log(`[TaskDetailPanel] Received ${contacts.length} contacts:`, contacts)

          // For INDIVIDUAL clients without any contacts, fetch the client details and create pseudo-contact
          if (contacts.length === 0) {
            const clientResponse = await fetch(`/api/clients/${clientId}`)
            if (clientResponse.ok) {
              const clientData = await clientResponse.json()
              if (clientData.type === "INDIVIDUAL") {
                const individualContact = {
                  id: clientData.id,
                  name: clientData.name,
                  email: clientData.email || null
                }
                console.log("[TaskDetailPanel] Creating individual pseudo-contact:", individualContact)
                setClientContacts([individualContact])
                return
              }
            }
          }

          console.log("[TaskDetailPanel] Setting client contacts:", contacts.length, "contacts")
          setClientContacts(contacts)
        } else {
          console.error(`[TaskDetailPanel] Failed to fetch contacts: ${contactsResponse.status}`)
          setClientContacts([])
        }
      } catch (error) {
        console.error("[TaskDetailPanel] Error fetching contacts:", error)
        setClientContacts([])
      }
    }

    // Fetch contacts when task client changes (either from task data or form selection)
    // Fall back to project client if task has no client
    const clientId = formData.clientId || task?.client?.id || projectClient?.id
    if (isOpen && clientId) {
      console.log(`[TaskDetailPanel] Triggering contact fetch for clientId: ${clientId}`)
      fetchContactsForClient(clientId)
    } else {
      // No client selected, clear contacts
      console.log("[TaskDetailPanel] No client ID available, clearing contacts")
      setClientContacts([])
    }
  }, [isOpen, formData.clientId, task?.client?.id, projectClient?.id])

  // Load task data when task changes
  useEffect(() => {
    if (task) {
      setFormData({
        name: task.name,
        description: task.description || "",
        wbsCode: task.wbsCode || "",
        status: task.status,
        priority: task.priority,
        startDate: task.startDate ? task.startDate.split("T")[0] : "",
        endDate: task.endDate ? task.endDate.split("T")[0] : "",
        progress: task.progress,
        assigneeId: task.assignee?.id || "",
        clientId: task.client?.id || "",
        contactId: task.contact?.id || "",
        requestedById: task.requestedBy?.id || "",
      })
      // Set assignment mode based on existing data
      if (task.client || task.contact) {
        setAssignmentMode("client")
      } else {
        setAssignmentMode("consultant")
      }
      // Reset edit mode when task changes
      setIsEditing(false)
      // Load comments
      loadComments()
    }
  }, [task])

  // Reset edit mode and mobile tab when panel closes
  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false)
      setMobileTab("details")
    }
  }, [isOpen])

  const loadComments = async () => {
    if (!task) return
    setIsLoadingComments(true)
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/${task.id}/comments`)
      if (response.ok) {
        const data = await response.json()
        setComments(data.comments || [])
      }
    } catch (error) {
      console.error("Error loading comments:", error)
    } finally {
      setIsLoadingComments(false)
    }
  }

  const handleSave = async () => {
    if (!task) return

    const hasChildren = subtasks.length > 0

    // If task has children and status is being changed to DONE or BLOCKED, cascade to children
    if (hasChildren && formData.status !== task.status) {
      if (formData.status === "DONE") {
        if (!confirm("Al marcar esta tarea como completada, todas las subtareas también se marcarán como completadas. ¿Continuar?")) {
          return
        }
      } else if (formData.status === "BLOCKED") {
        if (!confirm("Al marcar esta tarea como bloqueada, todas las subtareas también se marcarán como bloqueadas. ¿Continuar?")) {
          return
        }
      }
    }

    setIsSaving(true)
    try {
      // Build update payload - exclude progress if task has children (auto-calculated)
      const dataToSend: any = {
        taskId: task.id,
        ...formData,
        assigneeId: assignmentMode === "consultant" ? (formData.assigneeId || null) : null,
        clientId: assignmentMode === "client" ? (formData.clientId || null) : null,
        contactId: assignmentMode === "client" ? (formData.contactId || null) : null,
        requestedById: formData.requestedById || null,
        startDate: formData.startDate || null,
        endDate: formData.endDate || null,
      }

      // Remove progress if task has children (it will be auto-calculated)
      if (hasChildren) {
        delete dataToSend.progress
      }

      const response = await fetch(`/api/projects/${projectId}/tasks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dataToSend),
      })

      if (!response.ok) {
        throw new Error("Failed to update task")
      }

      sileo.success({ title: "Tarea actualizada exitosamente" })
      setIsEditing(false)
      onUpdate()
    } catch (error) {
      console.error("Error updating task:", error)
      sileo.error({ title: "Error al actualizar la tarea" })
    } finally {
      setIsSaving(false)
    }
  }

  const handleAddComment = async () => {
    if (!task || !newComment.trim()) return

    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment }),
      })

      if (!response.ok) {
        throw new Error("Failed to add comment")
      }

      setNewComment("")
      loadComments()
      sileo.success({ title: "Comment added" })
    } catch (error) {
      console.error("Error adding comment:", error)
      sileo.error({ title: "Failed to add comment" })
    }
  }

  const handleAddDependency = async (dependencyData: {
    predecessorId: string
    dependentId: string
    dependencyType: string
    lagDays: number
  }) => {
    if (!task) return

    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/${task.id}/dependencies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dependencyData),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to add dependency")
      }

      sileo.success({ title: "Dependencia agregada exitosamente" })

      // Close panel, refresh data, then reopen with updated task
      const taskId = task.id
      onClose()
      await onUpdate()

      // Small delay to ensure data is refreshed
      setTimeout(() => {
        // Find and reopen the updated task
        const updatedTask = tasks.find(t => t.id === taskId)
        if (updatedTask) {
          onTaskNavigate(updatedTask)
        }
      }, 100)
    } catch (error: any) {
      console.error("Error adding dependency:", error)
      sileo.error({ title: error.message || "Error al agregar dependencia" })
    }
  }

  const handleRemoveDependency = async (dependencyId: string) => {
    if (!task) return

    try {
      const response = await fetch(
        `/api/projects/${projectId}/tasks/${task.id}/dependencies?dependencyId=${dependencyId}`,
        {
          method: "DELETE",
        }
      )

      if (!response.ok) {
        throw new Error("Failed to remove dependency")
      }

      sileo.success({ title: "Dependencia eliminada" })

      // Close panel, refresh data, then reopen with updated task
      const taskId = task.id
      onClose()
      await onUpdate()

      // Small delay to ensure data is refreshed
      setTimeout(() => {
        // Find and reopen the updated task
        const updatedTask = tasks.find(t => t.id === taskId)
        if (updatedTask) {
          onTaskNavigate(updatedTask)
        }
      }, 100)
    } catch (error) {
      console.error("Error removing dependency:", error)
      sileo.error({ title: "Error al eliminar dependencia" })
    }
  }

  const formatDependencyType = (type: string) => {
    switch (type) {
      case "FINISH_TO_START":
        return "FS"
      case "START_TO_START":
        return "SS"
      case "FINISH_TO_FINISH":
        return "FF"
      case "START_TO_FINISH":
        return "SF"
      default:
        return type
    }
  }

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2)
  }

  const getSubtasks = () => {
    if (!task) return []
    return tasks.filter((t) => t.parentTaskId === task.id)
  }

  if (!task) return null

  const subtasks = getSubtasks()

  // Check if project is locked (IMPLEMENTATION + ACTIVE)
  const isLocked = project?.type === "IMPLEMENTATION" && project?.status === "ACTIVE"
  const canRevertDone = !isLocked

  return (
    <>
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:max-w-4xl p-0 overflow-hidden" showClose={false}>
        <div className="flex h-full">
          {/* Activity Log - Left Side (Desktop Only) */}
          <div className="hidden md:flex w-2/5 border-r flex-col bg-muted/30">
            <div className="p-6 border-b bg-background">
              <h3 className="font-semibold text-lg">Activity Log</h3>
              <p className="text-sm text-muted-foreground">Task comments and updates</p>
            </div>

            <ScrollArea className="flex-1 p-4">
              {isLoadingComments ? (
                <div className="text-center text-sm text-muted-foreground py-8">
                  Loading activity...
                </div>
              ) : comments.length === 0 ? (
                <div className="text-center text-sm text-muted-foreground py-8">
                  No activity yet. Add the first comment!
                </div>
              ) : (
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div key={comment.id} className="flex gap-3">
                      <Avatar className="h-8 w-8 flex-shrink-0">
                        <AvatarFallback className="text-xs">
                          {getInitials(comment.user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-sm">{comment.user.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(comment.createdAt), "MMM d, h:mm a")}
                          </span>
                        </div>
                        <p className="text-sm text-foreground bg-background rounded-lg p-3 border">
                          {comment.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            {/* Comment Input */}
            <div className="p-4 border-t bg-background">
              <div className="flex gap-2">
                <Textarea
                  placeholder="Add a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  rows={2}
                  className="resize-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      handleAddComment()
                    }
                  }}
                />
                <Button
                  size="icon"
                  onClick={handleAddComment}
                  disabled={!newComment.trim()}
                  className="flex-shrink-0"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Press Cmd/Ctrl + Enter to send
              </p>
            </div>
          </div>

          {/* Task Details - Right Side */}
          <div className="flex-1 flex flex-col">
            {/* Mobile Header with Dynamic Title and Close Button */}
            <div className="md:hidden flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-2">
                {mobileTab === "details" ? (
                  <>
                    <FileText className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-semibold">Detalles de Tarea</h2>
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-semibold">Actividad</h2>
                    {comments.length > 0 && (
                      <span className="text-sm text-muted-foreground">({comments.length})</span>
                    )}
                  </>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="h-8 w-8"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Mobile Tabs */}
            <div className="md:hidden border-b">
              <Tabs value={mobileTab} onValueChange={(v) => setMobileTab(v as "details" | "activity")} className="w-full">
                <TabsList className="w-full grid grid-cols-2 rounded-none h-11 bg-background">
                  <TabsTrigger
                    value="details"
                    className="rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent"
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Detalles
                  </TabsTrigger>
                  <TabsTrigger
                    value="activity"
                    className="rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent"
                  >
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Actividad
                    {comments.length > 0 && <span className="ml-1 text-xs opacity-70">({comments.length})</span>}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {/* Mobile Activity Tab Content */}
            {mobileTab === "activity" && (
              <div className="flex flex-col md:hidden h-full">
                <ScrollArea className="flex-1 p-4">
                  {isLoadingComments ? (
                    <div className="text-center text-sm text-muted-foreground py-8">
                      Cargando actividad...
                    </div>
                  ) : comments.length === 0 ? (
                    <div className="text-center text-sm text-muted-foreground py-8">
                      No hay actividad aún. ¡Agrega el primer comentario!
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {comments.map((comment) => (
                        <div key={comment.id} className="flex gap-3">
                          <Avatar className="h-8 w-8 flex-shrink-0">
                            <AvatarFallback className="text-xs">
                              {getInitials(comment.user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 space-y-1">
                            <div className="flex items-baseline gap-2">
                              <span className="font-medium text-sm">{comment.user.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {format(new Date(comment.createdAt), "MMM d, h:mm a")}
                              </span>
                            </div>
                            <p className="text-sm text-foreground bg-background rounded-lg p-3 border">
                              {comment.content}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>

                {/* Comment Input */}
                <div className="p-4 border-t bg-background">
                  <div className="flex gap-2">
                    <Textarea
                      placeholder="Agregar un comentario..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      rows={2}
                      className="resize-none"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                          handleAddComment()
                        }
                      }}
                    />
                    <Button
                      size="icon"
                      onClick={handleAddComment}
                      disabled={!newComment.trim()}
                      className="flex-shrink-0"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Presiona Cmd/Ctrl + Enter para enviar
                  </p>
                </div>
              </div>
            )}

            {/* Mobile Details Tab Content & Desktop Content */}
            <div className={cn("flex flex-col h-full", mobileTab === "activity" && "hidden md:flex")}>
            <SheetHeader className="p-4 sm:p-6 border-b flex-shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-4">
                <div className="space-y-2">
                  {isEditing ? (
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="text-lg font-semibold"
                      placeholder="Task name"
                    />
                  ) : (
                    <SheetTitle className="text-lg sm:text-xl">{task.name}</SheetTitle>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    {task.wbsCode && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Hash className="h-3 w-3" />
                        {task.wbsCode}
                      </div>
                    )}
                    <TaskStatusBadge status={task.status} />
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskReportBadge taskId={task.id} preload />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  {isEditing ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsEditing(false)
                          // Reset form data
                          if (task) {
                            setFormData({
                              name: task.name,
                              description: task.description || "",
                              wbsCode: task.wbsCode || "",
                              status: task.status,
                              priority: task.priority,
                              startDate: task.startDate ? task.startDate.split("T")[0] : "",
                              endDate: task.endDate ? task.endDate.split("T")[0] : "",
                              progress: task.progress,
                              assigneeId: task.assignee?.id || "",
                              clientId: task.client?.id || "",
                              contactId: task.contact?.id || "",
                              requestedById: task.requestedBy?.id || "",
                            })
                          }
                        }}
                        disabled={isSaving}
                        className="w-full sm:w-auto"
                      >
                        <X className="mr-1 h-4 w-4" />
                        Cancelar
                      </Button>
                      <Button size="sm" onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto">
                        <Save className="mr-1 h-4 w-4" />
                        {isSaving ? "Guardar" : "Guardar"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => setIsEditing(true)} className="w-full sm:w-auto">
                        Editar Tarea
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setIsAddToReportDialogOpen(true)}
                        className="w-full sm:w-auto"
                      >
                        <FileText className="mr-1 h-4 w-4" />
                        Agregar al Reporte
                      </Button>
                      {onDelete && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => setIsDeleteDialogOpen(true)}
                          className="w-full sm:w-auto"
                        >
                          <Trash2 className="mr-1 h-4 w-4" />
                          Eliminar
                        </Button>
                      )}
                    </>
                  )}
                </div>
                </div>
                {/* Desktop Close Button */}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="hidden md:flex h-8 w-8 shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </SheetHeader>

            {/* Lock Warning Alert */}
            {isLocked && (
              <Alert variant="default" className="mx-4 sm:mx-6 mt-4 border-yellow-500 bg-yellow-50">
                <Lock className="h-4 w-4" />
                <AlertTitle>Proyecto Bloqueado</AlertTitle>
                <AlertDescription>
                  Este proyecto está publicado. Las fechas no pueden ser modificadas y el estado DONE no puede ser revertido.
                </AlertDescription>
              </Alert>
            )}

            <ScrollArea className="flex-1">
              <div className="p-4 sm:p-6 space-y-6">
                {/* Description */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Descripción
                  </Label>
                  {isEditing ? (
                    <Textarea
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Agregar una descripción..."
                      rows={4}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {task.description || "No se proporcionó descripción"}
                    </p>
                  )}
                </div>

                <Separator />

                {/* Status and Priority */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Estado</Label>
                    {isEditing ? (
                      <Select
                        value={formData.status}
                        onValueChange={(value) => {
                          const newStatus = value as TaskStatus

                          // Prevent reverting DONE when project is locked
                          if (task.status === "DONE" && newStatus !== "DONE" && isLocked) {
                            sileo.error({ title: "No se puede revertir el estado DONE: El proyecto está publicado y bloqueado" })
                            return
                          }

                          // If changing to TODO, reset progress to 0
                          if (newStatus === "TODO" && formData.status !== "TODO") {
                            setFormData({ ...formData, status: newStatus, progress: 0 })
                          } else {
                            setFormData({ ...formData, status: newStatus })
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="TODO">Por Hacer</SelectItem>
                          <SelectItem value="IN_PROGRESS">En Progreso</SelectItem>
                          <SelectItem value="BLOCKED">Bloqueado</SelectItem>
                          <SelectItem value="REVIEW">Revisión</SelectItem>
                          <SelectItem value="DONE">Hecho</SelectItem>
                          <SelectItem value="CANCELLED">Cancelado</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <div>
                        <TaskStatusBadge status={task.status} />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Prioridad</Label>
                    {isEditing ? (
                      <Select
                        value={formData.priority}
                        onValueChange={(value) =>
                          setFormData({ ...formData, priority: value as TaskPriority })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="LOW">Baja</SelectItem>
                          <SelectItem value="MEDIUM">Media</SelectItem>
                          <SelectItem value="HIGH">Alta</SelectItem>
                          <SelectItem value="URGENT">Urgente</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <div>
                        <TaskPriorityBadge priority={task.priority} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Assignment Section */}
                <div className="space-y-4">
                  {/* Assignment Mode Toggle */}
                  {isEditing && (
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">Consultor</span>
                      </div>
                      <Switch
                        checked={assignmentMode === "client"}
                        onCheckedChange={(checked) => {
                          setAssignmentMode(checked ? "client" : "consultant")
                          // Clear both assignments when switching
                          setFormData({
                            ...formData,
                            assigneeId: "",
                            clientId: checked ? (projectClient?.id || "") : "",
                            contactId: "",
                          })
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">Cliente</span>
                      </div>
                    </div>
                  )}

                  {/* Consultant Assignment */}
                  {assignmentMode === "consultant" && (
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <User className="h-4 w-4" />
                        Asignado a (Consultor)
                      </Label>
                      {isEditing ? (
                        <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={assigneePopoverOpen}
                              className="w-full justify-between font-normal"
                            >
                              {formData.assigneeId
                                ? users.find((user) => user.id === formData.assigneeId)?.name || "Seleccionar consultor"
                                : "Sin asignar"}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[300px] p-0" align="start">
                            <Command>
                              <CommandInput placeholder="Buscar consultor..." />
                              <CommandList>
                                <CommandEmpty>No se encontraron consultores.</CommandEmpty>
                                <CommandGroup>
                                  <CommandItem
                                    value="sin-asignar"
                                    onSelect={() => {
                                      setFormData({ ...formData, assigneeId: "" })
                                      setAssigneePopoverOpen(false)
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        !formData.assigneeId ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    Sin asignar
                                  </CommandItem>
                                  {users.map((user) => (
                                    <CommandItem
                                      key={user.id}
                                      value={user.name}
                                      onSelect={() => {
                                        setFormData({ ...formData, assigneeId: user.id })
                                        setAssigneePopoverOpen(false)
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          formData.assigneeId === user.id ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      {user.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">
                              {task.assignee ? getInitials(task.assignee.name) : "UN"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm">
                            {task.assignee?.name || "Sin asignar"}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Client Assignment */}
                  {assignmentMode === "client" && (
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        Asignado a (Cliente)
                      </Label>
                      {isEditing ? (
                        <>
                          {projectClient?.type === "INDIVIDUAL" ? (
                            <Input
                              value={projectClient.name}
                              disabled
                              className="bg-muted cursor-not-allowed"
                            />
                          ) : projectClient?.type === "COMPANY" ? (
                            <Popover open={contactPopoverOpen} onOpenChange={setContactPopoverOpen}>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  aria-expanded={contactPopoverOpen}
                                  className="w-full justify-between font-normal"
                                >
                                  {formData.contactId
                                    ? `${projectClient.name} - ${clientContacts.find((c) => c.id === formData.contactId)?.name || "Contacto"}`
                                    : `${projectClient.name} (Empresa)`}
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-[300px] p-0" align="start">
                                <Command>
                                  <CommandInput placeholder="Buscar contacto..." />
                                  <CommandList>
                                    <CommandEmpty>No se encontraron contactos.</CommandEmpty>
                                    <CommandGroup>
                                      <CommandItem
                                        value={`${projectClient.name} empresa`}
                                        onSelect={() => {
                                          setFormData({ ...formData, contactId: "" })
                                          setContactPopoverOpen(false)
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-4 w-4",
                                            !formData.contactId ? "opacity-100" : "opacity-0"
                                          )}
                                        />
                                        {projectClient.name} (Empresa)
                                      </CommandItem>
                                      {clientContacts.map((contact) => (
                                        <CommandItem
                                          key={contact.id}
                                          value={`${projectClient.name} ${contact.name}`}
                                          onSelect={() => {
                                            setFormData({ ...formData, contactId: contact.id })
                                            setContactPopoverOpen(false)
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              "mr-2 h-4 w-4",
                                              formData.contactId === contact.id ? "opacity-100" : "opacity-0"
                                            )}
                                          />
                                          {projectClient.name} - {contact.name}
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              No hay información del cliente disponible
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">
                              <Building2 className="h-4 w-4" />
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm">
                            {task.contact
                              ? `${task.client?.name || "Cliente"} - ${task.contact.name}`
                              : task.client?.name || "Sin asignar"}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <Separator />

                {/* Requested By */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Solicitado Por
                  </Label>
                  {isEditing ? (
                    <>
                      <Popover open={requestedByPopoverOpen} onOpenChange={setRequestedByPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={requestedByPopoverOpen}
                            className="w-full justify-between font-normal"
                          >
                            {formData.requestedById
                              ? clientContacts.find((contact) => contact.id === formData.requestedById)?.name || "Seleccionar contacto"
                              : "Ninguno"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[300px] p-0" align="start">
                          <Command>
                            <CommandInput placeholder="Buscar contacto..." />
                            <CommandList>
                              <CommandEmpty>No se encontraron contactos.</CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  value="ninguno"
                                  onSelect={() => {
                                    setFormData({ ...formData, requestedById: "" })
                                    setRequestedByPopoverOpen(false)
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      !formData.requestedById ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  Ninguno
                                </CommandItem>
                                {clientContacts.map((contact) => (
                                  <CommandItem
                                    key={contact.id}
                                    value={contact.name}
                                    onSelect={() => {
                                      setFormData({ ...formData, requestedById: contact.id })
                                      setRequestedByPopoverOpen(false)
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        formData.requestedById === contact.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {contact.name}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      {clientContacts.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          No hay contactos disponibles para este cliente
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-xs">
                          {task.requestedBy ? getInitials(task.requestedBy.name) : "?"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <span className="text-sm font-medium">
                          {task.requestedBy?.name || "No especificado"}
                        </span>
                        {task.requestedBy?.email && (
                          <p className="text-xs text-muted-foreground">{task.requestedBy.email}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      Fecha de inicio
                    </Label>
                    {isEditing ? (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !formData.startDate && "text-muted-foreground"
                            )}
                            disabled={isLocked}
                          >
                            <Calendar className="mr-2 h-4 w-4" />
                            {formData.startDate ? (
                              format(parseDate(formData.startDate)!, "PPP")
                            ) : (
                              <span>Seleccionar fecha</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={parseDate(formData.startDate)}
                            onSelect={(date) => {
                              const newStartDate = date ? format(date, "yyyy-MM-dd") : ""
                              // If new start date is after current end date, clear end date
                              if (newStartDate && formData.endDate && newStartDate > formData.endDate) {
                                setFormData({
                                  ...formData,
                                  startDate: newStartDate,
                                  endDate: ""
                                })
                              } else {
                                setFormData({
                                  ...formData,
                                  startDate: newStartDate
                                })
                              }
                            }}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <p className="text-sm">
                        {task.startDate
                          ? format(parseDate(task.startDate)!, "MMM d, yyyy")
                          : "Sin definir"}
                      </p>
                    )}
                    {isEditing && isLocked && (
                      <p className="text-xs text-muted-foreground">
                        Fechas bloqueadas (proyecto publicado)
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      Fecha de cierre
                    </Label>
                    {isEditing ? (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !formData.endDate && "text-muted-foreground"
                            )}
                            disabled={isLocked}
                          >
                            <Calendar className="mr-2 h-4 w-4" />
                            {formData.endDate ? (
                              format(parseDate(formData.endDate)!, "PPP")
                            ) : (
                              <span>Seleccionar fecha</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={parseDate(formData.endDate)}
                            onSelect={(date) => {
                              setFormData({
                                ...formData,
                                endDate: date ? format(date, "yyyy-MM-dd") : ""
                              })
                            }}
                            disabled={(date) => {
                              // Disable dates before start date
                              if (formData.startDate) {
                                const startDate = parseDate(formData.startDate)
                                if (startDate) {
                                  // Set time to start of day for comparison
                                  const startOfStartDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
                                  const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
                                  return compareDate < startOfStartDate
                                }
                              }
                              return false
                            }}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <p className="text-sm">
                        {task.endDate ? format(parseDate(task.endDate)!, "MMM d, yyyy") : "Sin definir"}
                      </p>
                    )}
                    {isEditing && isLocked && (
                      <p className="text-xs text-muted-foreground">
                        Fechas bloqueadas (proyecto publicado)
                      </p>
                    )}
                  </div>
                </div>

                {/* Progress */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Progreso
                  </Label>
                  {isEditing ? (
                    <div className="space-y-2">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        value={formData.progress === 0 ? "" : formData.progress}
                        placeholder="0"
                        onChange={(e) => {
                          const value = e.target.value === "" ? 0 : parseInt(e.target.value)
                          const newProgress = Math.min(100, Math.max(0, value || 0))

                          // If setting progress to 100, auto-change status to DONE
                          if (newProgress === 100 && formData.status !== "DONE") {
                            setFormData({ ...formData, progress: newProgress, status: "DONE" })
                          } else {
                            setFormData({ ...formData, progress: newProgress })
                          }
                        }}
                        disabled={subtasks.length > 0}
                        className={subtasks.length > 0 ? "bg-muted cursor-not-allowed" : ""}
                      />
                      <Progress value={formData.progress} className="h-2" />
                      {subtasks.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          El progreso se calcula automáticamente basado en las subtareas
                        </p>
                      )}
                      {formData.progress === 100 && formData.status === "TODO" && (
                        <p className="text-xs text-amber-600">
                          El estado se cambiará automáticamente a "Done" al guardar
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Progress value={task.progress} className="h-2" />
                      <p className="text-sm text-muted-foreground">
                        {task.progress}% completado
                        {subtasks.length > 0 && " (calculado de subtareas)"}
                      </p>
                    </div>
                  )}
                </div>

                {/* Dependencies Section */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Link2 className="h-4 w-4" />
                      Dependencias
                    </h3>
                    {isEditing && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsAddDependencyDialogOpen(true)}
                        className="w-full sm:w-auto"
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Agregar
                      </Button>
                    )}
                  </div>

                  {/* Predecessors */}
                  {task.dependencies && task.dependencies.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">Predecesoras</Label>
                      {task.dependencies.map((dep) => (
                        <div
                          key={dep.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2 rounded bg-muted/50"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <ArrowRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="text-sm truncate">
                                {dep.predecessor.wbsCode ? `${dep.predecessor.wbsCode} - ` : ""}
                                {dep.predecessor.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="info" className="text-xs">
                                {formatDependencyType(dep.dependencyType)}
                              </Badge>
                              {dep.lagDays > 0 && (
                                <span className="text-xs text-muted-foreground">
                                  +{dep.lagDays}d
                                </span>
                              )}
                            </div>
                          </div>
                          {isEditing && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveDependency(dep.id)
                              }}
                              className="w-full sm:w-auto"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Successors */}
                  {task.dependents && task.dependents.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">Sucesoras</Label>
                      {task.dependents.map((dep) => (
                        <div
                          key={dep.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2 rounded bg-muted/50"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <ArrowRight className="h-3 w-3 text-muted-foreground rotate-180 flex-shrink-0" />
                              <span className="text-sm truncate">
                                {dep.dependent.wbsCode ? `${dep.dependent.wbsCode} - ` : ""}
                                {dep.dependent.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="info" className="text-xs">
                                {formatDependencyType(dep.dependencyType)}
                              </Badge>
                              {dep.lagDays > 0 && (
                                <span className="text-xs text-muted-foreground">+{dep.lagDays}d</span>
                              )}
                            </div>
                          </div>
                          {isEditing && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveDependency(dep.id)
                              }}
                              className="w-full sm:w-auto"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* No dependencies message */}
                  {(!task.dependencies || task.dependencies.length === 0) &&
                    (!task.dependents || task.dependents.length === 0) && (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No hay dependencias configuradas
                      </p>
                    )}
                </div>

                {/* Parent Task */}
                {task.parentTask && (
                  <div className="space-y-2">
                    <Label>Tarea Principal</Label>
                    <button
                      onClick={() => {
                        const parentTask = tasks.find((t) => t.id === task.parentTask?.id)
                        if (parentTask) {
                          onTaskNavigate(parentTask)
                        }
                      }}
                      className="w-full rounded-lg bg-muted p-3 hover:bg-muted/80 transition-colors text-left"
                    >
                      <p className="text-sm font-medium">{task.parentTask.name}</p>
                      {task.parentTask.wbsCode && (
                        <p className="text-xs text-muted-foreground">
                          WBS: {task.parentTask.wbsCode}
                        </p>
                      )}
                    </button>
                  </div>
                )}

                {/* Subtasks */}
                {subtasks.length > 0 && (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-base">Subtareas</Label>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span>{subtasks.filter(s => s.status === "DONE").length} / {subtasks.length} completadas</span>
                          <span className="font-medium">{Math.round((subtasks.reduce((sum, s) => sum + s.progress, 0) / subtasks.length))}%</span>
                        </div>
                      </div>
                      <Progress
                        value={Math.round((subtasks.reduce((sum, s) => sum + s.progress, 0) / subtasks.length))}
                        className="h-2"
                      />
                    </div>

                    <div className="grid gap-2">
                      {subtasks
                        .sort((a, b) => {
                          // Sort by status priority: TODO, IN_PROGRESS, BLOCKED, REVIEW, DONE, CANCELLED
                          const statusOrder = { TODO: 0, IN_PROGRESS: 1, BLOCKED: 2, REVIEW: 3, DONE: 4, CANCELLED: 5 }
                          const statusDiff = statusOrder[a.status] - statusOrder[b.status]
                          if (statusDiff !== 0) return statusDiff
                          // Then sort by WBS code
                          return (a.wbsCode || "").localeCompare(b.wbsCode || "")
                        })
                        .map((subtask, index, array) => {
                          const prevSubtask = index > 0 ? array[index - 1] : null
                          const showStatusDivider = prevSubtask && prevSubtask.status !== subtask.status

                          return (
                            <div key={subtask.id}>
                              {showStatusDivider && (
                                <div className="flex items-center gap-2 py-2">
                                  <div className="h-px flex-1 bg-border" />
                                  <span className="text-xs font-medium text-muted-foreground">
                                    {subtask.status === "IN_PROGRESS" && "En Progreso"}
                                    {subtask.status === "BLOCKED" && "Bloqueadas"}
                                    {subtask.status === "REVIEW" && "En Revisión"}
                                    {subtask.status === "DONE" && "Completadas"}
                                    {subtask.status === "CANCELLED" && "Canceladas"}
                                  </span>
                                  <div className="h-px flex-1 bg-border" />
                                </div>
                              )}
                              <button
                                onClick={() => onTaskNavigate(subtask)}
                                className="w-full rounded-lg border bg-card p-3 hover:bg-accent/50 transition-colors text-left group"
                              >
                                <div className="flex items-start gap-3">
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="flex items-center gap-2">
                                      {subtask.wbsCode && (
                                        <span className="text-xs font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                          {subtask.wbsCode}
                                        </span>
                                      )}
                                      <TaskStatusBadge status={subtask.status} />
                                    </div>
                                    <p className="text-sm font-medium group-hover:text-primary transition-colors">
                                      {subtask.name}
                                    </p>
                                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                      {subtask.assignee && (
                                        <div className="flex items-center gap-1.5">
                                          <Avatar className="h-5 w-5">
                                            <AvatarFallback className="text-[10px]">
                                              {getInitials(subtask.assignee.name)}
                                            </AvatarFallback>
                                          </Avatar>
                                          <span>{subtask.assignee.name}</span>
                                        </div>
                                      )}
                                      {subtask.endDate && (
                                        <span className="flex items-center gap-1">
                                          <Calendar className="h-3 w-3" />
                                          {format(parseDate(subtask.endDate)!, "MMM d")}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end gap-1">
                                    <div className="text-sm font-medium">{subtask.progress}%</div>
                                    <Progress value={subtask.progress} className="h-1 w-16" />
                                  </div>
                                </div>
                              </button>
                            </div>
                          )
                        })}
                    </div>
                  </div>
                )}

                {/* Metadata */}
                <Separator />
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>Creado por: {task.creator.name}</p>
                  {task.createdAt && (
                    <p>Creado: {format(new Date(task.createdAt), "MMM d, yyyy 'at' h:mm a")}</p>
                  )}
                  {task.updatedAt && (
                    <p>Actualizado: {format(new Date(task.updatedAt), "MMM d, yyyy 'at' h:mm a")}</p>
                  )}
                </div>
              </div>
            </ScrollArea>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>

    {/* Delete Confirmation Dialog */}
    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminar Tarea</AlertDialogTitle>
          <AlertDialogDescription>
            ¿Estás seguro de que deseas eliminar esta tarea?
            {task && task._count.subtasks > 0 && (
              <span className="font-semibold"> Esto también eliminará todas las {task._count.subtasks} subtarea(s).</span>
            )}
            {" "}Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (task && onDelete) {
                onDelete(task.id)
                setIsDeleteDialogOpen(false)
                onClose()
              }
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Add Dependency Dialog */}
    {task && (
      <AddDependencyDialog
        task={task}
        allTasks={tasks}
        isOpen={isAddDependencyDialogOpen}
        onClose={() => setIsAddDependencyDialogOpen(false)}
        onAdd={handleAddDependency}
      />
    )}

    {/* Add to Report Dialog */}
    {task && (
      <AddToReportDialog
        task={task}
        isOpen={isAddToReportDialogOpen}
        onClose={() => setIsAddToReportDialogOpen(false)}
        onSuccess={onUpdate}
      />
    )}
  </>
  )
}
